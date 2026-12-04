import { contextBridge, ipcRenderer } from 'electron'
import type {
  ActiveModal,
  AppSettings,
  BridgeStatePayload,
  ExportResult,
  HotkeyMap,
  OverlayErrorState,
  OverlayFooterState,
  SettingsTab,
  ToastItem
} from '../src/bridge/schemas'

let cachedState: BridgeStatePayload = ipcRenderer.sendSync('onrecord:get-state-sync')
const listeners = new Set<(state: BridgeStatePayload) => void>()

ipcRenderer.on('onrecord:state', (_event, nextState: BridgeStatePayload) => {
  cachedState = nextState
  listeners.forEach((fn) => fn(nextState))
})

const api = {
  getState: (): BridgeStatePayload => cachedState,
  subscribe: (listener: (state: BridgeStatePayload) => void): (() => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
  startRecording: () => ipcRenderer.send('onrecord:action', 'startRecording'),
  triggerStartStopHotkey: () => ipcRenderer.send('onrecord:action', 'triggerStartStopHotkey'),
  pauseResume: () => ipcRenderer.send('onrecord:action', 'pauseResume'),
  stopAndSave: () => ipcRenderer.send('onrecord:action', 'stopAndSave'),
  toggleOverlay: () => ipcRenderer.send('onrecord:action', 'toggleOverlay'),
  minimizeToPill: () => ipcRenderer.send('onrecord:action', 'minimizeToPill'),
  restoreFromPill: () => ipcRenderer.send('onrecord:action', 'restoreFromPill'),
  setCompact: (compact: boolean) => ipcRenderer.send('onrecord:action', 'setCompact', compact),
  setClickThrough: (enabled: boolean) =>
    ipcRenderer.send('onrecord:action', 'setClickThrough', enabled),
  addBookmark: () => ipcRenderer.send('onrecord:action', 'addBookmark'),
  copyConsentScript: (mode: 'script' | 'chat') =>
    ipcRenderer.send('onrecord:action', 'copyConsentScript', mode),
  markConsentNoted: () => ipcRenderer.send('onrecord:action', 'markConsentNoted'),
  skipConsentBanner: () => ipcRenderer.send('onrecord:action', 'skipConsentBanner'),
  setOverlayOpacity: (opacity: number) =>
    ipcRenderer.send('onrecord:action', 'setOverlayOpacity', opacity),
  adjustTextSize: (delta: number) =>
    ipcRenderer.send('onrecord:action', 'adjustTextSize', delta),
  resetTextSize: () => ipcRenderer.send('onrecord:action', 'resetTextSize'),
  setFooterState: (state: OverlayFooterState) =>
    ipcRenderer.send('onrecord:action', 'setFooterState', state),
  setErrorState: (state: OverlayErrorState) =>
    ipcRenderer.send('onrecord:action', 'setErrorState', state),
  dismissTryItHint: () => ipcRenderer.send('onrecord:action', 'dismissTryItHint'),
  setActiveWindow: (win: BridgeStatePayload['activeWindow']) =>
    ipcRenderer.send('onrecord:action', 'setActiveWindow', win),
  openLibrary: (sessionId?: string) =>
    ipcRenderer.send('onrecord:action', 'openLibrary', sessionId),
  openSettings: (tab?: SettingsTab) => ipcRenderer.send('onrecord:action', 'openSettings', tab),
  openOnboarding: (step?: 1 | 2 | 3) => ipcRenderer.send('onrecord:action', 'openOnboarding', step),
  openModal: (modal: ActiveModal, sessionId?: string | null) =>
    ipcRenderer.send('onrecord:action', 'openModal', modal, sessionId),
  closeModal: () => ipcRenderer.send('onrecord:action', 'closeModal'),
  requestQuit: () => ipcRenderer.send('onrecord:action', 'requestQuit'),
  confirmQuitStopAndSave: () => ipcRenderer.send('onrecord:action', 'confirmQuitStopAndSave'),
  selectMicrophone: (deviceId: string) =>
    ipcRenderer.send('onrecord:action', 'selectMicrophone', deviceId),
  selectSystemAudio: (deviceId: string) =>
    ipcRenderer.send('onrecord:action', 'selectSystemAudio', deviceId),
  setMicPermission: (perm: 'granted' | 'blocked') =>
    ipcRenderer.send('onrecord:action', 'setMicPermission', perm),
  toggleOfflineMode: () => ipcRenderer.send('onrecord:action', 'toggleOfflineMode'),
  updateSettings: (patch: Partial<AppSettings>) =>
    ipcRenderer.send('onrecord:action', 'updateSettings', patch),
  updateHotkey: (key: keyof HotkeyMap, combo: string): { conflictWith: string | null } =>
    ipcRenderer.sendSync('onrecord:update-hotkey', key, combo),
  revertHotkeys: () => ipcRenderer.send('onrecord:action', 'revertHotkeys'),
  resetHotkeys: () => ipcRenderer.send('onrecord:action', 'resetHotkeys'),
  openDataFolder: () => ipcRenderer.send('onrecord:action', 'openDataFolder'),
  openWindowsMicSettings: () => ipcRenderer.send('onrecord:action', 'openWindowsMicSettings'),
  setOnboardingStep: (step: 1 | 2 | 3) =>
    ipcRenderer.send('onrecord:action', 'setOnboardingStep', step),
  completeOnboarding: () => ipcRenderer.send('onrecord:action', 'completeOnboarding'),
  skipOnboarding: () => ipcRenderer.send('onrecord:action', 'skipOnboarding'),
  attachLiveMicTest: async () => false,
  detachLiveMicTest: () => {},
  selectSession: (sessionId: string) =>
    ipcRenderer.send('onrecord:action', 'selectSession', sessionId),
  renameSession: (sessionId: string, title: string) =>
    ipcRenderer.send('onrecord:action', 'renameSession', sessionId, title),
  copySessionTranscript: (sessionId: string) =>
    ipcRenderer.send('onrecord:action', 'copySessionTranscript', sessionId),
  deleteSession: (sessionId: string) =>
    ipcRenderer.send('onrecord:action', 'deleteSession', sessionId),
  deleteAllData: () => ipcRenderer.send('onrecord:action', 'deleteAllData'),
  exportSession: (
    sessionId: string,
    format: 'md' | 'txt' | 'srt',
    options?: { forceAnyway?: boolean; folderPath?: string }
  ): Promise<ExportResult> =>
    ipcRenderer.invoke('onrecord:export-session', sessionId, format, options),
  pushToast: (toast: Omit<ToastItem, 'id' | 'createdAt'>) =>
    ipcRenderer.send('onrecord:action', 'pushToast', toast),
  dismissToast: (id: string) => ipcRenderer.send('onrecord:action', 'dismissToast', id),
  resetMockScript: () => ipcRenderer.send('onrecord:action', 'resetMockScript')
}

contextBridge.exposeInMainWorld('VaartaNotes', api)
contextBridge.exposeInMainWorld('vinxa', api)
