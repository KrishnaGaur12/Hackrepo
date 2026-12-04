import {
  BridgeStatePayloadSchema,
  type ActiveModal,
  type AppSettings,
  type BridgeStatePayload,
  type ExportResult,
  type HotkeyMap,
  type OverlayErrorState,
  type OverlayFooterState,
  type SettingsTab,
  type ToastItem,
  type TranscriptEntry
} from './schemas'
import {
  BRAND,
  CONSENT_SCRIPT,
  DEFAULT_HOTKEYS,
  DEFAULT_SETTINGS,
  SAMPLE_DEVICES,
  SAMPLE_LIVE_ENTRIES,
  SAMPLE_SESSIONS
} from './sampleData'
import { DualAnalyserMeterEngine } from './audioEngine'

export type BridgeListener = (state: BridgeStatePayload) => void

export interface OnRecordBridge {
  getState: () => BridgeStatePayload
  subscribe: (listener: BridgeListener) => () => void
  // Recording lifecycle
  startRecording: () => void
  triggerStartStopHotkey: () => void
  pauseResume: () => void
  stopAndSave: () => void
  toggleOverlay: () => void
  minimizeToPill: () => void
  restoreFromPill: () => void
  setCompact: (compact: boolean) => void
  setClickThrough: (enabled: boolean) => void
  addBookmark: () => void
  // Consent banner actions
  copyConsentScript: (mode: 'script' | 'chat') => void
  markConsentNoted: () => void
  skipConsentBanner: () => void
  // Overlay visual & audio device actions
  setOverlayOpacity: (opacity: number) => void
  adjustTextSize: (delta: number) => void
  resetTextSize: () => void
  setFooterState: (state: OverlayFooterState) => void
  setErrorState: (state: OverlayErrorState) => void
  dismissTryItHint: () => void
  // Navigation & Windows
  setActiveWindow: (win: BridgeStatePayload['activeWindow']) => void
  openLibrary: (sessionId?: string) => void
  openSettings: (tab?: SettingsTab) => void
  openOnboarding: (step?: 1 | 2 | 3) => void
  openModal: (modal: ActiveModal, sessionId?: string | null) => void
  closeModal: () => void
  requestQuit: () => void
  confirmQuitStopAndSave: () => void
  // Devices & Settings
  selectMicrophone: (deviceId: string) => void
  selectSystemAudio: (deviceId: string) => void
  setMicPermission: (perm: 'granted' | 'blocked') => void
  toggleOfflineMode: () => void
  updateSettings: (patch: Partial<AppSettings>) => void
  updateHotkey: (key: keyof HotkeyMap, combo: string) => { conflictWith: string | null }
  revertHotkeys: () => void
  resetHotkeys: () => void
  openDataFolder: () => void
  openWindowsMicSettings: () => void
  // Onboarding
  setOnboardingStep: (step: 1 | 2 | 3) => void
  completeOnboarding: () => void
  skipOnboarding: () => void
  attachLiveMicTest: () => Promise<boolean>
  detachLiveMicTest: () => void
  // Library & Sessions
  selectSession: (sessionId: string) => void
  renameSession: (sessionId: string, title: string) => void
  copySessionTranscript: (sessionId: string) => void
  deleteSession: (sessionId: string) => void
  deleteAllData: () => void
  exportSession: (
    sessionId: string,
    format: 'md' | 'txt' | 'srt',
    options?: { forceAnyway?: boolean; folderPath?: string }
  ) => Promise<ExportResult>
  // Toasts
  pushToast: (toast: Omit<ToastItem, 'id' | 'createdAt'>) => void
  dismissToast: (id: string) => void
  resetMockScript: () => void
}

const SCRIPT_REPLAY_PHASES: Array<{
  delayMs: number
  apply: (entries: TranscriptEntry[]) => TranscriptEntry[]
  lagSeconds?: number
}> = [
  {
    delayMs: 2200,
    lagSeconds: 1.2,
    apply: (entries) => entries.slice(0, 4)
  },
  {
    delayMs: 4200,
    lagSeconds: 1.4,
    apply: () => SAMPLE_LIVE_ENTRIES.slice(0, 5) // adds Overlap
  },
  {
    delayMs: 6200,
    lagSeconds: 1.1,
    apply: () => SAMPLE_LIVE_ENTRIES.slice(0, 7) // adds Remote + Bookmark
  },
  {
    delayMs: 8000,
    lagSeconds: 1.6,
    apply: () => SAMPLE_LIVE_ENTRIES.slice(0, 8) // adds Partial grey italic
  },
  {
    delayMs: 10200,
    lagSeconds: 1.2,
    apply: () => [
      ...SAMPLE_LIVE_ENTRIES.slice(0, 7),
      {
        id: 'e-8',
        kind: 'line',
        speaker: 'You',
        timestamp: '12:43',
        seconds: 763,
        text: 'Let me check my calendar and confirm by end of day.'
      }
    ]
  }
]

function formatDuration(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = Math.floor(totalSeconds % 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function formatShortDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = Math.floor(totalSeconds % 60)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function createInitialState(): BridgeStatePayload {
  return BridgeStatePayloadSchema.parse({
    recorder: {
      status: 'recording',
      elapsedSeconds: 751, // 00:12:31
      compact: false,
      overlayVisible: true,
      minimizedToPill: false,
      clickThrough: false,
      consentBannerVisible: true,
      consentBannerRemainingSec: 30,
      consentNoted: false,
      startFlashVisible: false,
      tryItHintVisible: false,
      footerState: 'listening',
      errorState: 'none',
      lagSeconds: 1.2,
      blockedRequests: 14,
      bytesSent: 0,
      micLevel: 0.42,
      remoteLevel: 0.35,
      liveEntries: SAMPLE_LIVE_ENTRIES,
      stopConfirmPending: false
    },
    settings: structuredClone(DEFAULT_SETTINGS),
    sessions: structuredClone(SAMPLE_SESSIONS),
    devices: structuredClone(SAMPLE_DEVICES),
    toasts: [],
    selectedSessionId: SAMPLE_SESSIONS[0]?.id ?? null,
    activeSettingsTab: 'audio',
    activeWindow: 'overlay',
    activeModal: 'none',
    pendingDeleteSessionId: null,
    onboardingCompleted: true,
    onboardingStep: 1
  })
}

export function createMockBridge(): OnRecordBridge {
  let state = createInitialState()
  const listeners = new Set<BridgeListener>()
  const meterEngine = new DualAnalyserMeterEngine()
  let replayTimers: number[] = []
  let stopConfirmTimer: number | null = null
  let startFlashTimer: number | null = null
  let scriptIndex = 0

  const emit = () => {
    const validated = BridgeStatePayloadSchema.parse(state)
    state = validated
    listeners.forEach((fn) => fn(validated))
  }

  const pushToastInternal = (toast: Omit<ToastItem, 'id' | 'createdAt'>) => {
    const nextToast: ToastItem = {
      ...toast,
      id: `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: Date.now()
    }
    const next = [...state.toasts, nextToast].slice(-3)
    state = { ...state, toasts: next }
    emit()
  }

  const clearReplayTimers = () => {
    replayTimers.forEach((id) => window.clearTimeout(id))
    replayTimers = []
  }

  const scheduleReplayLoop = () => {
    clearReplayTimers()
    SCRIPT_REPLAY_PHASES.forEach((phase) => {
      const id = window.setTimeout(() => {
        if (state.recorder.status !== 'recording') return
        state = {
          ...state,
          recorder: {
            ...state.recorder,
            lagSeconds: phase.lagSeconds ?? state.recorder.lagSeconds,
            liveEntries: phase.apply(state.recorder.liveEntries)
          }
        }
        emit()
      }, phase.delayMs)
      replayTimers.push(id)
    })
  }

  // 1-second simulation ticker: elapsed timer, consent 30s countdown, blocked requests ticking, hotkey revert countdown
  window.setInterval(() => {
    let changed = false
    let nextRecorder = { ...state.recorder }
    let nextSettings = state.settings

    if (nextRecorder.status === 'recording') {
      nextRecorder.elapsedSeconds += 1
      changed = true

      if (nextRecorder.consentBannerVisible && nextRecorder.consentBannerRemainingSec > 0) {
        const nextRem = Math.max(0, nextRecorder.consentBannerRemainingSec - 1)
        nextRecorder.consentBannerRemainingSec = nextRem
        if (nextRem === 0) {
          nextRecorder.consentBannerVisible = false
        }
      }

      // Blocked outbound requests gently increment while offline mode is on; bytesSent stays strictly 0
      if (state.settings.privacy.offlineMode && nextRecorder.elapsedSeconds % 5 === 0) {
        nextRecorder.blockedRequests += 1
      }

      // Subtle realistic lag jitter between 0.9 s and 1.8 s
      if (nextRecorder.elapsedSeconds % 4 === 0) {
        const lags = [1.1, 1.2, 1.4, 0.9, 1.3]
        scriptIndex = (scriptIndex + 1) % lags.length
        nextRecorder.lagSeconds = lags[scriptIndex] ?? 1.2
      }
    }

    if (nextSettings.hotkeyRevertSeconds > 0) {
      const rem = nextSettings.hotkeyRevertSeconds - 1
      nextSettings = {
        ...nextSettings,
        hotkeyRevertSeconds: rem,
        previousHotkeys: rem === 0 ? null : nextSettings.previousHotkeys
      }
      changed = true
    }

    if (changed) {
      state = { ...state, recorder: nextRecorder, settings: nextSettings }
      emit()
    }
  }, 1000)

  // 60 fps level meter loop powered by Web Audio AnalyserNode
  let meterRaf = 0
  const tickMeters = (now: number) => {
    const isRec = state.recorder.status === 'recording'
    const isPaused = state.recorder.status === 'paused'
    const isOnboardingAudio = state.activeWindow === 'onboarding' && state.onboardingStep === 2
    const active = isRec || isOnboardingAudio
    const levels = meterEngine.sampleLevels(
      now,
      active,
      isPaused,
      state.recorder.footerState === 'no_remote_audio'
    )
    if (
      Math.abs(levels.mic - state.recorder.micLevel) > 0.008 ||
      Math.abs(levels.remote - state.recorder.remoteLevel) > 0.008
    ) {
      state = {
        ...state,
        recorder: {
          ...state.recorder,
          micLevel: levels.mic,
          remoteLevel: levels.remote
        }
      }
      emit()
    }
    meterRaf = window.requestAnimationFrame(tickMeters)
  }
  meterRaf = window.requestAnimationFrame(tickMeters)
  void meterRaf

  const startRecordingSession = () => {
    if (startFlashTimer) window.clearTimeout(startFlashTimer)
    state = {
      ...state,
      recorder: {
        ...state.recorder,
        status: 'recording',
        elapsedSeconds: 720, // starts at 12:00 to mirror live call replay cleanly
        overlayVisible: true,
        minimizedToPill: false,
        consentBannerVisible: state.settings.privacy.remindConsent,
        consentBannerRemainingSec: 30,
        consentNoted: false,
        startFlashVisible: true,
        tryItHintVisible: false,
        stopConfirmPending: false,
        footerState: 'listening',
        errorState: 'none',
        liveEntries: SAMPLE_LIVE_ENTRIES.slice(0, 3)
      }
    }
    emit()
    scheduleReplayLoop()
    pushToastInternal({
      title: 'Recording started',
      body: 'Offline. Nothing leaves this laptop.',
      variant: 'default',
      durationMs: 5000
    })

    startFlashTimer = window.setTimeout(() => {
      state = {
        ...state,
        recorder: {
          ...state.recorder,
          startFlashVisible: false
        }
      }
      emit()
    }, 1500)
  }

  const stopAndSaveSession = () => {
    clearReplayTimers()
    if (stopConfirmTimer) window.clearTimeout(stopConfirmTimer)
    const durationLabel = formatShortDuration(Math.max(1, state.recorder.elapsedSeconds))
    const newId = `session-${Date.now()}`
    const finalizedEntries = state.recorder.liveEntries.map((entry) =>
      entry.kind === 'partial' ? { ...entry, kind: 'line' as const } : entry
    )
    const newSession = {
      id: newId,
      title: 'Client sync · Dec 4',
      dateLabel: 'Dec 4 · 14:15',
      fullDateLabel: `Dec 4, 2026 · ${durationLabel} · ${state.settings.aiModel.resolvedModel} · ${
        state.settings.privacy.offlineMode ? 'Offline' : 'Standard'
      }`,
      createdAtIso: '2026-12-04T14:15:00',
      durationLabel,
      durationSeconds: Math.max(60, state.recorder.elapsedSeconds),
      model: state.settings.aiModel.resolvedModel,
      offline: state.settings.privacy.offlineMode,
      consentNoted: state.recorder.consentNoted,
      hasBookmarks: finalizedEntries.some((e) => e.kind === 'bookmark' || e.isBookmarked),
      entries: finalizedEntries
    }

    state = {
      ...state,
      sessions: [newSession, ...state.sessions],
      selectedSessionId: newId,
      recorder: {
        ...state.recorder,
        status: 'idle',
        minimizedToPill: false,
        stopConfirmPending: false,
        consentBannerVisible: false,
        startFlashVisible: false
      }
    }
    emit()
    pushToastInternal({
      title: 'Recording stopped',
      body: `${durationLabel} saved to your library.`,
      variant: 'success',
      durationMs: 5000,
      actionLabel: 'Open',
      actionType: 'open_library',
      sessionId: newId
    })
  }

  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    startRecording: startRecordingSession,
    triggerStartStopHotkey: () => {
      if (state.recorder.status === 'idle' || state.recorder.status === 'stopped') {
        startRecordingSession()
        return
      }
      if (state.recorder.stopConfirmPending) {
        stopAndSaveSession()
        return
      }
      state = {
        ...state,
        recorder: { ...state.recorder, stopConfirmPending: true }
      }
      emit()
      pushToastInternal({
        title: 'Press Ctrl+Alt+R again to stop',
        body: 'Within 3 seconds.',
        variant: 'warning',
        durationMs: 3000
      })
      if (stopConfirmTimer) window.clearTimeout(stopConfirmTimer)
      stopConfirmTimer = window.setTimeout(() => {
        state = {
          ...state,
          recorder: { ...state.recorder, stopConfirmPending: false }
        }
        emit()
      }, 3000)
    },
    pauseResume: () => {
      if (state.recorder.status === 'recording') {
        state = {
          ...state,
          recorder: { ...state.recorder, status: 'paused' }
        }
        emit()
      } else if (state.recorder.status === 'paused') {
        state = {
          ...state,
          recorder: { ...state.recorder, status: 'recording' }
        }
        emit()
      }
    },
    stopAndSave: stopAndSaveSession,
    toggleOverlay: () => {
      if (state.recorder.minimizedToPill) {
        state = {
          ...state,
          recorder: { ...state.recorder, minimizedToPill: false, overlayVisible: true }
        }
      } else {
        state = {
          ...state,
          recorder: { ...state.recorder, overlayVisible: !state.recorder.overlayVisible }
        }
      }
      emit()
    },
    minimizeToPill: () => {
      if (state.recorder.status === 'recording' || state.recorder.status === 'paused') {
        state = {
          ...state,
          recorder: { ...state.recorder, minimizedToPill: true, overlayVisible: false }
        }
      } else {
        state = {
          ...state,
          recorder: { ...state.recorder, overlayVisible: false }
        }
      }
      emit()
    },
    restoreFromPill: () => {
      state = {
        ...state,
        recorder: { ...state.recorder, minimizedToPill: false, overlayVisible: true }
      }
      emit()
    },
    setCompact: (compact) => {
      state = { ...state, recorder: { ...state.recorder, compact } }
      emit()
    },
    setClickThrough: (clickThrough) => {
      state = { ...state, recorder: { ...state.recorder, clickThrough } }
      emit()
    },
    addBookmark: () => {
      const ts = formatShortDuration(state.recorder.elapsedSeconds)
      const bookmark: TranscriptEntry = {
        id: `bm-${Date.now()}`,
        kind: 'bookmark',
        timestamp: ts,
        seconds: state.recorder.elapsedSeconds,
        text: `Bookmark added · ${ts}`,
        isBookmarked: true
      }
      state = {
        ...state,
        recorder: {
          ...state.recorder,
          liveEntries: [...state.recorder.liveEntries, bookmark]
        }
      }
      emit()
    },
    copyConsentScript: (mode) => {
      void navigator.clipboard?.writeText(CONSENT_SCRIPT).catch(() => {})
      pushToastInternal({
        title: mode === 'chat' ? 'Script copied' : 'Script copied',
        body: mode === 'chat' ? 'Script copied. Paste it in the meeting chat.' : 'Script copied. Clipboard clears in 120 s.',
        variant: 'success',
        durationMs: 5000
      })
    },
    markConsentNoted: () => {
      state = {
        ...state,
        recorder: {
          ...state.recorder,
          consentBannerVisible: false,
          consentNoted: true
        }
      }
      emit()
    },
    skipConsentBanner: () => {
      state = {
        ...state,
        recorder: {
          ...state.recorder,
          consentBannerVisible: false,
          consentNoted: false
        }
      }
      emit()
    },
    setOverlayOpacity: (opacity) => {
      const clamped = Math.max(40, Math.min(100, Math.round(opacity)))
      state = {
        ...state,
        settings: {
          ...state.settings,
          overlay: { ...state.settings.overlay, opacity: clamped }
        }
      }
      emit()
    },
    adjustTextSize: (delta) => {
      const next = Math.max(10, Math.min(32, state.settings.overlay.textSize + delta))
      state = {
        ...state,
        settings: {
          ...state.settings,
          overlay: { ...state.settings.overlay, textSize: next }
        }
      }
      emit()
    },
    resetTextSize: () => {
      state = {
        ...state,
        settings: {
          ...state.settings,
          overlay: { ...state.settings.overlay, textSize: 14 }
        }
      }
      emit()
    },
    setFooterState: (footerState) => {
      state = { ...state, recorder: { ...state.recorder, footerState } }
      emit()
    },
    setErrorState: (errorState) => {
      state = { ...state, recorder: { ...state.recorder, errorState } }
      emit()
    },
    dismissTryItHint: () => {
      state = { ...state, recorder: { ...state.recorder, tryItHintVisible: false } }
      emit()
    },
    setActiveWindow: (activeWindow) => {
      state = { ...state, activeWindow }
      emit()
    },
    openLibrary: (sessionId) => {
      state = {
        ...state,
        activeWindow: 'library',
        selectedSessionId: sessionId ?? state.selectedSessionId ?? state.sessions[0]?.id ?? null
      }
      emit()
    },
    openSettings: (tab) => {
      state = {
        ...state,
        activeWindow: 'settings',
        activeSettingsTab: tab ?? state.activeSettingsTab
      }
      emit()
    },
    openOnboarding: (step = 1) => {
      state = {
        ...state,
        activeWindow: 'onboarding',
        onboardingStep: step
      }
      emit()
    },
    openModal: (modal, sessionId = null) => {
      // Hard Rule 1: No modal dialogs while recording except Quit while recording confirm
      const isRec = state.recorder.status === 'recording' || state.recorder.status === 'paused'
      if (isRec && modal !== 'quit_recording' && modal !== 'none') {
        if (modal === 'privacy_consent') {
          state = {
            ...state,
            activeWindow: 'settings',
            activeSettingsTab: 'privacy-storage'
          }
          emit()
          pushToastInternal({
            title: 'Privacy & storage opened',
            body: 'Recording stays uninterrupted.',
            variant: 'default',
            durationMs: 5000
          })
          return
        }
        pushToastInternal({
          title: 'Stop recording first',
          body: 'Dialogs stay hidden while a call is recording.',
          variant: 'warning',
          durationMs: 5000
        })
        return
      }
      state = {
        ...state,
        activeModal: modal,
        pendingDeleteSessionId: sessionId
      }
      emit()
    },
    closeModal: () => {
      state = { ...state, activeModal: 'none', pendingDeleteSessionId: null }
      emit()
    },
    requestQuit: () => {
      if (state.recorder.status === 'recording' || state.recorder.status === 'paused') {
        state = { ...state, activeModal: 'quit_recording' }
        emit()
      } else {
        pushToastInternal({
          title: 'VaartaNotes closed',
          body: 'Tray process stopped cleanly.',
          variant: 'default',
          durationMs: 4000
        })
      }
    },
    confirmQuitStopAndSave: () => {
      stopAndSaveSession()
      state = { ...state, activeModal: 'none' }
      emit()
    },
    selectMicrophone: (deviceId) => {
      const device = state.devices.find((d) => d.id === deviceId)
      state = {
        ...state,
        settings: {
          ...state.settings,
          audio: { ...state.settings.audio, microphoneId: deviceId }
        }
      }
      emit()
      if (device) {
        pushToastInternal({
          title: 'Audio device changed',
          body: `Now using ${device.label}.`,
          variant: 'default',
          durationMs: 5000
        })
      }
    },
    selectSystemAudio: (deviceId) => {
      const device = state.devices.find((d) => d.id === deviceId)
      state = {
        ...state,
        settings: {
          ...state.settings,
          audio: { ...state.settings.audio, systemAudioId: deviceId }
        }
      }
      emit()
      if (device) {
        pushToastInternal({
          title: 'Audio device changed',
          body: `Now using ${device.label}.`,
          variant: 'default',
          durationMs: 5000
        })
      }
    },
    setMicPermission: (micPermission) => {
      state = {
        ...state,
        settings: {
          ...state.settings,
          audio: { ...state.settings.audio, micPermission }
        }
      }
      emit()
    },
    toggleOfflineMode: () => {
      const nextOffline = !state.settings.privacy.offlineMode
      state = {
        ...state,
        settings: {
          ...state.settings,
          privacy: { ...state.settings.privacy, offlineMode: nextOffline }
        }
      }
      emit()
      pushToastInternal({
        title: nextOffline ? 'Offline mode on' : 'Offline mode off',
        body: nextOffline ? 'Network blocked. Works with Wi-Fi off.' : 'Outbound traffic allowed for updates.',
        variant: 'default',
        durationMs: 5000
      })
    },
    updateSettings: (patch) => {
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
      emit()
    },
    updateHotkey: (key, combo) => {
      const existingEntry = (Object.entries(state.settings.hotkeys) as Array<[keyof HotkeyMap, string]>).find(
        ([k, v]) => k !== key && v.toLowerCase() === combo.toLowerCase()
      )
      if (existingEntry) {
        const labelMap: Record<keyof HotkeyMap, string> = {
          startStop: 'Start / stop',
          pauseResume: 'Pause / resume',
          stopSave: 'Stop and save',
          toggleOverlay: 'Show / hide overlay',
          openLibrary: 'Open library',
          addBookmark: 'Add bookmark'
        }
        return { conflictWith: labelMap[existingEntry[0]] }
      }

      const prev = { ...state.settings.hotkeys }
      state = {
        ...state,
        settings: {
          ...state.settings,
          previousHotkeys: prev,
          hotkeyRevertSeconds: 60,
          hotkeys: {
            ...state.settings.hotkeys,
            [key]: combo
          }
        }
      }
      emit()
      pushToastInternal({
        title: 'Hotkeys changed',
        body: 'Revert in 0:60',
        variant: 'revert',
        durationMs: 60000,
        actionLabel: 'Revert',
        actionType: 'revert_hotkeys'
      })
      return { conflictWith: null }
    },
    revertHotkeys: () => {
      if (!state.settings.previousHotkeys) return
      state = {
        ...state,
        settings: {
          ...state.settings,
          hotkeys: { ...state.settings.previousHotkeys },
          previousHotkeys: null,
          hotkeyRevertSeconds: 0
        },
        toasts: state.toasts.filter((t) => t.actionType !== 'revert_hotkeys')
      }
      emit()
    },
    resetHotkeys: () => {
      const prev = { ...state.settings.hotkeys }
      state = {
        ...state,
        settings: {
          ...state.settings,
          previousHotkeys: prev,
          hotkeyRevertSeconds: 60,
          hotkeys: { ...DEFAULT_HOTKEYS }
        }
      }
      emit()
    },
    openDataFolder: () => {
      pushToastInternal({
        title: 'Data folder',
        body: `Stored locally at ${BRAND.dataFolder}.`,
        variant: 'default',
        durationMs: 5000
      })
    },
    openWindowsMicSettings: () => {
      pushToastInternal({
        title: 'Windows Settings',
        body: 'Opened ms-settings:privacy-microphone.',
        variant: 'default',
        durationMs: 5000
      })
    },
    setOnboardingStep: (onboardingStep) => {
      state = { ...state, onboardingStep }
      emit()
    },
    completeOnboarding: () => {
      state = {
        ...state,
        onboardingCompleted: true,
        activeWindow: 'overlay',
        recorder: {
          ...state.recorder,
          status: 'idle',
          overlayVisible: true,
          minimizedToPill: false,
          tryItHintVisible: true
        }
      }
      emit()
    },
    skipOnboarding: () => {
      state = {
        ...state,
        onboardingCompleted: true,
        activeWindow: 'overlay',
        recorder: {
          ...state.recorder,
          status: 'idle',
          overlayVisible: false,
          minimizedToPill: false
        }
      }
      emit()
    },
    attachLiveMicTest: () => meterEngine.attachLiveMicrophone(),
    detachLiveMicTest: () => meterEngine.detachLiveMicrophone(),
    selectSession: (selectedSessionId) => {
      state = { ...state, selectedSessionId }
      emit()
    },
    renameSession: (sessionId, title) => {
      const clean = title.trim()
      if (!clean) return
      state = {
        ...state,
        sessions: state.sessions.map((s) => (s.id === sessionId ? { ...s, title: clean } : s))
      }
      emit()
    },
    copySessionTranscript: (sessionId) => {
      const session = state.sessions.find((s) => s.id === sessionId)
      if (!session) return
      const plain = session.entries
        .map((e) => {
          if (e.kind === 'overlap' && e.overlapPair) {
            return `[${e.timestamp}] Remote: ${e.overlapPair.remoteText} / You: ${e.overlapPair.youText}`
          }
          if (e.kind === 'bookmark') return `[${e.timestamp}] ${e.text}`
          return `[${e.timestamp}] ${e.speaker ?? 'Note'}: ${e.text}`
        })
        .join('\n')
      void navigator.clipboard?.writeText(plain).catch(() => {})
      pushToastInternal({
        title: 'Copied',
        body: 'Clipboard clears in 60 s.',
        variant: 'success',
        durationMs: 5000
      })
    },
    deleteSession: (sessionId) => {
      const target = state.sessions.find((s) => s.id === sessionId)
      const remaining = state.sessions.filter((s) => s.id !== sessionId)
      state = {
        ...state,
        sessions: remaining,
        selectedSessionId:
          state.selectedSessionId === sessionId ? (remaining[0]?.id ?? null) : state.selectedSessionId,
        activeModal: 'none',
        pendingDeleteSessionId: null
      }
      emit()
      if (target) {
        pushToastInternal({
          title: 'Session deleted',
          body: `${target.title}. Removed: audio file, transcript, search entries. Dec 4, 14:32:08.`,
          variant: 'receipt',
          durationMs: 8000
        })
      }
    },
    deleteAllData: () => {
      state = {
        ...state,
        sessions: [],
        selectedSessionId: null,
        activeModal: 'none',
        pendingDeleteSessionId: null,
        settings: structuredClone(DEFAULT_SETTINGS),
        recorder: {
          ...state.recorder,
          status: 'idle',
          elapsedSeconds: 0,
          liveEntries: [],
          consentBannerVisible: false
        }
      }
      emit()
      pushToastInternal({
        title: 'Session deleted',
        body: 'All sessions, recordings and settings removed. Dec 4, 14:32:08.',
        variant: 'receipt',
        durationMs: 8000
      })
    },
    exportSession: async (sessionId, format, options) => {
      const session = state.sessions.find((s) => s.id === sessionId)
      if (!session) {
        return { exportedPath: '', cloudSynced: false, cancelled: true }
      }
      const slug = session.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      const folderPath = options?.folderPath ?? 'C:\\Users\\Aarav\\OneDrive\\Documents'
      const exportedPath = `${folderPath}\\${slug}.${format}`
      const cloudSynced = /onedrive|dropbox|google drive|icloud/i.test(folderPath)

      if (cloudSynced && !options?.forceAnyway) {
        return { exportedPath, cloudSynced: true }
      }

      const content = formatExportContent(session.title, session.fullDateLabel, session.entries, format)
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${slug}.${format}`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)

      pushToastInternal({
        title: 'Transcript exported',
        body: `Saved ${slug}.${format} on this laptop.`,
        variant: 'success',
        durationMs: 5000
      })
      return { exportedPath, cloudSynced: false }
    },
    pushToast: pushToastInternal,
    dismissToast: (id) => {
      state = { ...state, toasts: state.toasts.filter((t) => t.id !== id) }
      emit()
    },
    resetMockScript: () => {
      state = createInitialState()
      emit()
      scheduleReplayLoop()
    }
  }
}

function formatExportContent(
  title: string,
  meta: string,
  entries: TranscriptEntry[],
  format: 'md' | 'txt' | 'srt'
): string {
  if (format === 'srt') {
    return entries
      .map((e, idx) => {
        const start = formatSrtTime(e.seconds)
        const end = formatSrtTime(e.seconds + 4)
        const body =
          e.kind === 'overlap' && e.overlapPair
            ? `Remote: ${e.overlapPair.remoteText}\nYou: ${e.overlapPair.youText}`
            : e.speaker
              ? `${e.speaker}: ${e.text}`
              : e.text
        return `${idx + 1}\n${start} --> ${end}\n${body}\n`
      })
      .join('\n')
  }
  if (format === 'md') {
    const lines = entries.map((e) => {
      if (e.kind === 'overlap' && e.overlapPair) {
        return `- **${e.timestamp} Overlap**: *Remote:* ${e.overlapPair.remoteText} / *You:* ${e.overlapPair.youText}`
      }
      if (e.kind === 'bookmark') return `- **${e.timestamp} Bookmark**: ${e.text}`
      return `- **${e.speaker ?? 'Note'}** \`${e.timestamp}\`: ${e.text}`
    })
    return `# ${title}\n\n${meta}\n\n${lines.join('\n')}\n`
  }
  return `${title}\n${meta}\n${'='.repeat(title.length)}\n\n${entries
    .map((e) => {
      if (e.kind === 'overlap' && e.overlapPair) {
        return `[${e.timestamp}] Overlap | Remote: ${e.overlapPair.remoteText} | You: ${e.overlapPair.youText}`
      }
      return `[${e.timestamp}] ${e.speaker ? `${e.speaker}: ` : ''}${e.text}`
    })
    .join('\n')}\n`
}

function formatSrtTime(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = Math.floor(sec % 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},000`
}

export { formatDuration, formatShortDuration }
