import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  powerMonitor,
  screen,
  session,
  shell,
  Tray
} from 'electron'
import { join } from 'path'
import { mkdirSync, writeFileSync } from 'fs'
import zlib from 'zlib'
import {
  BridgeStatePayloadSchema,
  type AppSettings,
  type BridgeStatePayload,
  type ExportResult,
  type HotkeyMap,
  type RecorderStatus,
  type SettingsTab,
  type ToastItem
} from '../src/bridge/schemas'
import {
  CONSENT_SCRIPT,
  DEFAULT_HOTKEYS,
  DEFAULT_SETTINGS,
  SAMPLE_DEVICES,
  SAMPLE_LIVE_ENTRIES,
  SAMPLE_SESSIONS
} from '../src/bridge/sampleData'

let mainWindow: BrowserWindow | null = null
let overlayWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false

let state: BridgeStatePayload = BridgeStatePayloadSchema.parse({
  recorder: {
    status: 'idle',
    elapsedSeconds: 0,
    compact: false,
    overlayVisible: false,
    minimizedToPill: false,
    clickThrough: false,
    consentBannerVisible: false,
    consentBannerRemainingSec: 30,
    consentNoted: false,
    startFlashVisible: false,
    tryItHintVisible: false,
    footerState: 'listening',
    errorState: 'none',
    lagSeconds: 1.2,
    blockedRequests: 14,
    bytesSent: 0,
    micLevel: 0,
    remoteLevel: 0,
    liveEntries: SAMPLE_LIVE_ENTRIES,
    stopConfirmPending: false
  },
  settings: structuredClone(DEFAULT_SETTINGS),
  sessions: structuredClone(SAMPLE_SESSIONS),
  devices: structuredClone(SAMPLE_DEVICES),
  toasts: [],
  selectedSessionId: SAMPLE_SESSIONS[0]?.id ?? null,
  activeSettingsTab: 'audio',
  activeWindow: 'overview',
  activeModal: 'none',
  pendingDeleteSessionId: null,
  onboardingCompleted: false,
  onboardingStep: 1
})

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = Math.floor(sec % 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function getDataFolderPath(): string {
  return join(app.getPath('appData'), 'VaartaNotes')
}

function buildPngTrayIcon(status: RecorderStatus): Electron.NativeImage {
  const size = 16
  const raw = Buffer.alloc(size * (size * 4 + 1))

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1)
    raw[rowStart] = 0 // filter none
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4
      let r = 20
      let g = 20
      let b = 19
      let a = 255

      // Rounded frame mask
      const edge = (x === 0 || x === size - 1) && (y === 0 || y === size - 1)
      if (edge) a = 0

      // Vertical audio bars in sage mint (#93C9A3) matching editorial branding
      const isBar =
        (x === 4 && y >= 5 && y <= 10) ||
        (x === 7 && y >= 3 && y <= 12) ||
        (x === 10 && y >= 4 && y <= 11)
      if (isBar) {
        r = 147
        g = 201
        b = 163
      }

      // Status dot in bottom-right corner (terracotta rec / amber paused)
      const dx = x - 12
      const dy = y - 12
      if (dx * dx + dy * dy <= 6 && (status === 'recording' || status === 'paused')) {
        if (status === 'recording') {
          r = 217
          g = 78
          b = 40
        } else {
          r = 212
          g = 139
          b = 41
        }
      }

      raw[px] = r
      raw[px + 1] = g
      raw[px + 2] = b
      raw[px + 3] = a
    }
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6 // RGBA

  const idat = zlib.deflateSync(raw)
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const pngBuffer = Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', idat),
    makePngChunk('IEND', Buffer.alloc(0))
  ])
  return nativeImage.createFromBuffer(pngBuffer)
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcInput = Buffer.concat([typeBuf, data])
  const crc = crc32(crcInput)
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc >>> 0, 0)
  return Buffer.concat([len, typeBuf, data, crcBuf])
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i] ?? 0
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0)
    }
  }
  return c ^ 0xffffffff
}

function getWindowUrl(windowName: string): string {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    return `${devUrl}/app?window=${windowName}`
  }
  return `file://${join(__dirname, '../renderer/index.html')}?window=${windowName}#/app?window=${windowName}`
}

function broadcastState(): void {
  state = BridgeStatePayloadSchema.parse(state)
  BrowserWindow.getAllWindows().forEach((win) => {
    if (!win.isDestroyed()) {
      win.webContents.send('onrecord:state', state)
    }
  })
  syncTrayAndWindows()
}

function pushToast(toast: Omit<ToastItem, 'id' | 'createdAt'>): void {
  const item: ToastItem = {
    ...toast,
    id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: Date.now()
  }
  state = { ...state, toasts: [...state.toasts, item].slice(-3) }
  broadcastState()
}

function syncTrayAndWindows(): void {
  if (tray) {
    const tooltip =
      state.recorder.status === 'recording'
        ? `Recording ${formatDuration(state.recorder.elapsedSeconds)}${
            state.settings.privacy.offlineMode ? ' · Offline' : ''
          }`
        : state.recorder.status === 'paused'
          ? `Paused ${formatDuration(state.recorder.elapsedSeconds)}`
          : 'VaartaNotes: idle (Ctrl+Alt+R to record)'
    tray.setToolTip(tooltip)
    tray.setImage(buildPngTrayIcon(state.recorder.status))
    tray.setContextMenu(buildTrayContextMenu())
  }

  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.setContentProtection(state.settings.overlay.privacyMode)
    if (state.recorder.overlayVisible || state.recorder.minimizedToPill) {
      overlayWindow.showInactive()
    } else {
      overlayWindow.hide()
    }
  }
}

function buildTrayContextMenu(): Electron.Menu {
  const isRec = state.recorder.status === 'recording' || state.recorder.status === 'paused'
  const isPaused = state.recorder.status === 'paused'
  const mics = state.devices.filter((d) => d.kind === 'microphone')
  const systems = state.devices.filter((d) => d.kind === 'system')

  return Menu.buildFromTemplate([
    {
      label: isRec ? 'Stop recording' : 'Start recording',
      accelerator: state.settings.hotkeys.startStop,
      click: () => handleAction('triggerStartStopHotkey')
    },
    {
      label: isPaused ? 'Resume' : 'Pause',
      accelerator: state.settings.hotkeys.pauseResume,
      enabled: isRec,
      click: () => handleAction('pauseResume')
    },
    {
      label: 'Stop and save',
      accelerator: state.settings.hotkeys.stopSave,
      enabled: isRec,
      click: () => handleAction('stopAndSave')
    },
    { type: 'separator' },
    {
      label: state.recorder.overlayVisible ? 'Hide live transcript' : 'Show live transcript',
      accelerator: state.settings.hotkeys.toggleOverlay,
      click: () => handleAction('toggleOverlay')
    },
    {
      label: 'Open library',
      accelerator: state.settings.hotkeys.openLibrary,
      click: () => handleAction('openLibrary')
    },
    { type: 'separator' },
    {
      label: 'Offline mode',
      type: 'checkbox',
      checked: state.settings.privacy.offlineMode,
      click: () => handleAction('toggleOfflineMode')
    },
    {
      label: 'Microphone',
      submenu: mics.map((m) => ({
        label: m.label,
        type: 'radio' as const,
        checked: m.id === state.settings.audio.microphoneId,
        click: () => handleAction('selectMicrophone', m.id)
      }))
    },
    {
      label: 'System audio',
      submenu: systems.map((s) => ({
        label: s.label,
        type: 'radio' as const,
        checked: s.id === state.settings.audio.systemAudioId,
        click: () => handleAction('selectSystemAudio', s.id)
      }))
    },
    { type: 'separator' },
    {
      label: 'Privacy & consent…',
      click: () => {
        ensureMainWindow('library')
        handleAction('openModal', 'privacy_consent')
      }
    },
    {
      label: 'Settings…',
      click: () => handleAction('openSettings', 'audio')
    },
    { type: 'separator' },
    {
      label: 'Quit VaartaNotes',
      click: () => handleAction('requestQuit')
    }
  ])
}

function ensureOverlayWindow(): void {
  if (overlayWindow && !overlayWindow.isDestroyed()) return
  const workArea = screen.getPrimaryDisplay().workArea
  const width = 540
  const height = 430
  overlayWindow = new BrowserWindow({
    width,
    height,
    x: workArea.x + workArea.width - width - 24,
    y: workArea.y + workArea.height - height - 24,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    focusable: false,
    resizable: false,
    skipTaskbar: false,
    hasShadow: false,
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  overlayWindow.setContentProtection(state.settings.overlay.privacyMode)
  void overlayWindow.loadURL(getWindowUrl('overlay'))
}

function ensureMainWindow(target: 'overview' | 'library' | 'onboarding' | 'settings'): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = new BrowserWindow({
      width: 1200,
      height: 800,
      minWidth: 880,
      minHeight: 620,
      title: 'VaartaNotes — On the record. Off the cloud.',
      backgroundColor: '#E6E1D6',
      autoHideMenuBar: true,
      webPreferences: {
        preload: join(__dirname, '../preload/preload.js'),
        contextIsolation: true,
        nodeIntegration: false
      }
    })
    mainWindow.on('close', (e) => {
      if (!isQuitting) {
        e.preventDefault()
        mainWindow?.hide()
      }
    })
    void mainWindow.loadURL(getWindowUrl(target))
  } else {
    mainWindow.show()
    mainWindow.focus()
  }
}

function handleAction(action: string, ...args: unknown[]): void {
  switch (action) {
    case 'startRecording': {
      ensureOverlayWindow()
      state = {
        ...state,
        recorder: {
          ...state.recorder,
          status: 'recording',
          elapsedSeconds: 720,
          overlayVisible: true,
          minimizedToPill: false,
          consentBannerVisible: state.settings.privacy.remindConsent,
          consentBannerRemainingSec: 30,
          startFlashVisible: true
        }
      }
      broadcastState()
      pushToast({
        title: 'Recording started',
        body: 'Offline. Nothing leaves this laptop.',
        variant: 'default',
        durationMs: 5000
      })
      setTimeout(() => {
        state = { ...state, recorder: { ...state.recorder, startFlashVisible: false } }
        broadcastState()
      }, 1500)
      break
    }
    case 'triggerStartStopHotkey': {
      if (state.recorder.status === 'idle' || state.recorder.status === 'stopped') {
        handleAction('startRecording')
      } else if (state.recorder.stopConfirmPending) {
        handleAction('stopAndSave')
      } else {
        state = { ...state, recorder: { ...state.recorder, stopConfirmPending: true } }
        broadcastState()
        pushToast({
          title: 'Press Ctrl+Alt+R again to stop',
          body: 'Within 3 seconds.',
          variant: 'warning',
          durationMs: 3000
        })
        setTimeout(() => {
          state = { ...state, recorder: { ...state.recorder, stopConfirmPending: false } }
          broadcastState()
        }, 3000)
      }
      break
    }
    case 'pauseResume': {
      if (state.recorder.status === 'recording') {
        state = { ...state, recorder: { ...state.recorder, status: 'paused' } }
      } else if (state.recorder.status === 'paused') {
        state = { ...state, recorder: { ...state.recorder, status: 'recording' } }
      }
      broadcastState()
      break
    }
    case 'stopAndSave': {
      state = {
        ...state,
        recorder: {
          ...state.recorder,
          status: 'idle',
          minimizedToPill: false,
          stopConfirmPending: false,
          consentBannerVisible: false
        }
      }
      broadcastState()
      pushToast({
        title: 'Recording stopped',
        body: '42:10 saved to your library.',
        variant: 'success',
        durationMs: 5000,
        actionLabel: 'Open',
        actionType: 'open_library',
        sessionId: state.sessions[0]?.id
      })
      break
    }
    case 'toggleOverlay': {
      ensureOverlayWindow()
      state = {
        ...state,
        recorder: {
          ...state.recorder,
          minimizedToPill: false,
          overlayVisible: !state.recorder.overlayVisible
        }
      }
      broadcastState()
      break
    }
    case 'minimizeToPill': {
      state = {
        ...state,
        recorder: { ...state.recorder, minimizedToPill: true, overlayVisible: false }
      }
      broadcastState()
      break
    }
    case 'restoreFromPill': {
      state = {
        ...state,
        recorder: { ...state.recorder, minimizedToPill: false, overlayVisible: true }
      }
      broadcastState()
      break
    }
    case 'setCompact': {
      state = { ...state, recorder: { ...state.recorder, compact: Boolean(args[0]) } }
      broadcastState()
      break
    }
    case 'copyConsentScript': {
      clipboard.writeText(CONSENT_SCRIPT)
      const mode = args[0] === 'chat' ? 'chat' : 'script'
      pushToast({
        title: 'Script copied',
        body:
          mode === 'chat'
            ? 'Script copied. Paste it in the meeting chat.'
            : 'Script copied. Clipboard clears in 120 s.',
        variant: 'success',
        durationMs: 5000
      })
      break
    }
    case 'markConsentNoted': {
      state = {
        ...state,
        recorder: { ...state.recorder, consentBannerVisible: false, consentNoted: true }
      }
      broadcastState()
      break
    }
    case 'skipConsentBanner': {
      state = {
        ...state,
        recorder: { ...state.recorder, consentBannerVisible: false, consentNoted: false }
      }
      broadcastState()
      break
    }
    case 'setOverlayOpacity': {
      const opacity = Math.max(40, Math.min(100, Number(args[0]) || 88))
      state = {
        ...state,
        settings: { ...state.settings, overlay: { ...state.settings.overlay, opacity } }
      }
      broadcastState()
      break
    }
    case 'adjustTextSize': {
      const next = Math.max(
        10,
        Math.min(32, state.settings.overlay.textSize + (Number(args[0]) || 0))
      )
      state = {
        ...state,
        settings: { ...state.settings, overlay: { ...state.settings.overlay, textSize: next } }
      }
      broadcastState()
      break
    }
    case 'resetTextSize': {
      state = {
        ...state,
        settings: { ...state.settings, overlay: { ...state.settings.overlay, textSize: 14 } }
      }
      broadcastState()
      break
    }
    case 'openLibrary': {
      state = {
        ...state,
        activeWindow: 'library',
        selectedSessionId: (args[0] as string | undefined) ?? state.selectedSessionId
      }
      ensureMainWindow('library')
      broadcastState()
      break
    }
    case 'openSettings': {
      const tab = (args[0] as SettingsTab | undefined) ?? state.activeSettingsTab
      state = { ...state, activeWindow: 'settings', activeSettingsTab: tab }
      ensureMainWindow('settings')
      broadcastState()
      break
    }
    case 'openOnboarding': {
      const step = (args[0] as 1 | 2 | 3 | undefined) ?? 1
      state = { ...state, activeWindow: 'onboarding', onboardingStep: step }
      ensureMainWindow('onboarding')
      broadcastState()
      break
    }
    case 'setActiveWindow': {
      state = { ...state, activeWindow: args[0] as BridgeStatePayload['activeWindow'] }
      broadcastState()
      break
    }
    case 'openModal': {
      const modal = args[0] as BridgeStatePayload['activeModal']
      const isRec = state.recorder.status === 'recording' || state.recorder.status === 'paused'
      if (isRec && modal !== 'quit_recording' && modal !== 'none') {
        handleAction('openSettings', 'privacy-storage')
        return
      }
      state = {
        ...state,
        activeModal: modal,
        pendingDeleteSessionId: (args[1] as string | null | undefined) ?? null
      }
      broadcastState()
      break
    }
    case 'closeModal': {
      state = { ...state, activeModal: 'none', pendingDeleteSessionId: null }
      broadcastState()
      break
    }
    case 'requestQuit': {
      if (state.recorder.status === 'recording' || state.recorder.status === 'paused') {
        ensureMainWindow('library')
        state = { ...state, activeModal: 'quit_recording' }
        broadcastState()
      } else {
        isQuitting = true
        app.quit()
      }
      break
    }
    case 'confirmQuitStopAndSave': {
      handleAction('stopAndSave')
      isQuitting = true
      app.quit()
      break
    }
    case 'toggleOfflineMode': {
      const nextOffline = !state.settings.privacy.offlineMode
      state = {
        ...state,
        settings: {
          ...state.settings,
          privacy: { ...state.settings.privacy, offlineMode: nextOffline }
        }
      }
      broadcastState()
      pushToast({
        title: nextOffline ? 'Offline mode on' : 'Offline mode off',
        body: nextOffline ? 'Network blocked. Works with Wi-Fi off.' : 'Outbound traffic allowed.',
        variant: 'default',
        durationMs: 5000
      })
      break
    }
    case 'selectMicrophone': {
      const id = String(args[0])
      const dev = state.devices.find((d) => d.id === id)
      state = {
        ...state,
        settings: { ...state.settings, audio: { ...state.settings.audio, microphoneId: id } }
      }
      broadcastState()
      if (dev) {
        pushToast({
          title: 'Audio device changed',
          body: `Now using ${dev.label}.`,
          variant: 'default',
          durationMs: 5000
        })
      }
      break
    }
    case 'selectSystemAudio': {
      const id = String(args[0])
      const dev = state.devices.find((d) => d.id === id)
      state = {
        ...state,
        settings: { ...state.settings, audio: { ...state.settings.audio, systemAudioId: id } }
      }
      broadcastState()
      if (dev) {
        pushToast({
          title: 'Audio device changed',
          body: `Now using ${dev.label}.`,
          variant: 'default',
          durationMs: 5000
        })
      }
      break
    }
    case 'updateSettings': {
      const patch = args[0] as Partial<AppSettings>
      state = {
        ...state,
        settings: {
          ...state.settings,
          ...patch,
          audio: { ...state.settings.audio, ...patch.audio },
          overlay: { ...state.settings.overlay, ...patch.overlay },
          aiModel: { ...state.settings.aiModel, ...patch.aiModel },
          privacy: { ...state.settings.privacy, ...patch.privacy }
        }
      }
      broadcastState()
      break
    }
    case 'openDataFolder': {
      const dir = getDataFolderPath()
      mkdirSync(dir, { recursive: true })
      void shell.openPath(dir)
      break
    }
    case 'openWindowsMicSettings': {
      void shell.openExternal('ms-settings:privacy-microphone')
      break
    }
    case 'completeOnboarding': {
      ensureOverlayWindow()
      state = {
        ...state,
        onboardingCompleted: true,
        activeWindow: 'overlay',
        recorder: {
          ...state.recorder,
          overlayVisible: true,
          tryItHintVisible: true
        }
      }
      mainWindow?.hide()
      broadcastState()
      break
    }
    case 'skipOnboarding': {
      state = { ...state, onboardingCompleted: true }
      mainWindow?.hide()
      broadcastState()
      break
    }
    case 'setOnboardingStep': {
      state = { ...state, onboardingStep: args[0] as 1 | 2 | 3 }
      broadcastState()
      break
    }
    case 'selectSession': {
      state = { ...state, selectedSessionId: String(args[0]) }
      broadcastState()
      break
    }
    case 'renameSession': {
      const [id, title] = args as [string, string]
      state = {
        ...state,
        sessions: state.sessions.map((s) => (s.id === id ? { ...s, title } : s))
      }
      broadcastState()
      break
    }
    case 'deleteSession': {
      const id = String(args[0])
      const target = state.sessions.find((s) => s.id === id)
      const remaining = state.sessions.filter((s) => s.id !== id)
      state = {
        ...state,
        sessions: remaining,
        selectedSessionId: remaining[0]?.id ?? null,
        activeModal: 'none',
        pendingDeleteSessionId: null
      }
      broadcastState()
      if (target) {
        pushToast({
          title: 'Session deleted',
          body: `${target.title}. Removed: audio file, transcript, search entries. Dec 4, 14:32:08.`,
          variant: 'receipt',
          durationMs: 8000
        })
      }
      break
    }
    case 'deleteAllData': {
      state = {
        ...state,
        sessions: [],
        selectedSessionId: null,
        activeModal: 'none',
        settings: structuredClone(DEFAULT_SETTINGS)
      }
      broadcastState()
      break
    }
    case 'revertHotkeys': {
      if (state.settings.previousHotkeys) {
        state = {
          ...state,
          settings: {
            ...state.settings,
            hotkeys: { ...state.settings.previousHotkeys },
            previousHotkeys: null,
            hotkeyRevertSeconds: 0
          }
        }
        broadcastState()
      }
      break
    }
    case 'resetHotkeys': {
      state = {
        ...state,
        settings: { ...state.settings, hotkeys: { ...DEFAULT_HOTKEYS } }
      }
      broadcastState()
      break
    }
    case 'dismissToast': {
      state = { ...state, toasts: state.toasts.filter((t) => t.id !== args[0]) }
      broadcastState()
      break
    }
  }
}

function registerGlobalHotkeys(): void {
  globalShortcut.unregisterAll()
  const hk = state.settings.hotkeys
  globalShortcut.register(hk.startStop.replace('Ctrl', 'CommandOrControl'), () =>
    handleAction('triggerStartStopHotkey')
  )
  globalShortcut.register(hk.pauseResume.replace('Ctrl', 'CommandOrControl'), () =>
    handleAction('pauseResume')
  )
  globalShortcut.register(hk.stopSave.replace('Ctrl', 'CommandOrControl'), () =>
    handleAction('stopAndSave')
  )
  globalShortcut.register(hk.toggleOverlay.replace('Ctrl', 'CommandOrControl'), () =>
    handleAction('toggleOverlay')
  )
  globalShortcut.register(hk.openLibrary.replace('Ctrl', 'CommandOrControl'), () =>
    handleAction('openLibrary')
  )
}

void app.whenReady().then(() => {
  // Enforce Offline Mode outbound request blocking
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    const isLocal =
      details.url.startsWith('http://localhost') ||
      details.url.startsWith('http://127.0.0.1') ||
      details.url.startsWith('file://') ||
      details.url.startsWith('devtools://') ||
      details.url.startsWith('data:') ||
      details.url.startsWith('blob:')

    if (state.settings.privacy.offlineMode && !isLocal) {
      state = {
        ...state,
        recorder: {
          ...state.recorder,
          blockedRequests: state.recorder.blockedRequests + 1
        }
      }
      broadcastState()
      callback({ cancel: true })
      return
    }
    callback({})
  })

  ipcMain.on('onrecord:get-state-sync', (event) => {
    event.returnValue = state
  })

  ipcMain.on('onrecord:action', (_event, action: string, ...args: unknown[]) => {
    handleAction(action, ...args)
  })

  ipcMain.on('onrecord:update-hotkey', (event, key: keyof HotkeyMap, combo: string) => {
    const conflict = (Object.entries(state.settings.hotkeys) as Array<[keyof HotkeyMap, string]>).find(
      ([k, v]) => k !== key && v.toLowerCase() === combo.toLowerCase()
    )
    if (conflict) {
      event.returnValue = { conflictWith: conflict[0] }
      return
    }
    state = {
      ...state,
      settings: {
        ...state.settings,
        previousHotkeys: { ...state.settings.hotkeys },
        hotkeyRevertSeconds: 60,
        hotkeys: { ...state.settings.hotkeys, [key]: combo }
      }
    }
    registerGlobalHotkeys()
    broadcastState()
    event.returnValue = { conflictWith: null }
  })

  ipcMain.handle(
    'onrecord:export-session',
    async (_event, sessionId: string, format: 'md' | 'txt' | 'srt'): Promise<ExportResult> => {
      const target = state.sessions.find((s) => s.id === sessionId)
      if (!target) return { exportedPath: '', cloudSynced: false, cancelled: true }
      const slug = target.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
      const res = await dialog.showSaveDialog({
        defaultPath: join(app.getPath('documents'), `${slug}.${format}`)
      })
      if (res.canceled || !res.filePath) {
        return { exportedPath: '', cloudSynced: false, cancelled: true }
      }
      const lines = target.entries.map((e) => `[${e.timestamp}] ${e.speaker ?? 'Note'}: ${e.text}`)
      writeFileSync(res.filePath, `${target.title}\n\n${lines.join('\n')}`, 'utf-8')
      const cloudSynced = /onedrive|dropbox|google drive|icloud/i.test(res.filePath)
      return { exportedPath: res.filePath, cloudSynced }
    }
  )

  tray = new Tray(buildPngTrayIcon(state.recorder.status))
  tray.on('click', () => handleAction('toggleOverlay'))
  syncTrayAndWindows()
  registerGlobalHotkeys()
  ensureOverlayWindow()
  ensureMainWindow('overview')

  powerMonitor.on('lock-screen', () => {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.hide()
    }
  })

  powerMonitor.on('unlock-screen', () => {
    if (
      overlayWindow &&
      !overlayWindow.isDestroyed() &&
      (state.recorder.status === 'recording' || state.recorder.status === 'paused') &&
      state.recorder.overlayVisible
    ) {
      overlayWindow.showInactive()
    }
  })

  setInterval(() => {
    if (state.recorder.status === 'recording') {
      state = {
        ...state,
        recorder: {
          ...state.recorder,
          elapsedSeconds: state.recorder.elapsedSeconds + 1
        }
      }
      broadcastState()
    }
  }, 1000)
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})
