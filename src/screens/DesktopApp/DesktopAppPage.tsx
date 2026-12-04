import React, { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  FolderOpen,
  Globe,
  Home,
  Layers,
  Mic,
  Power,
  Radio,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  SlidersHorizontal,
  type LucideIcon
} from 'lucide-react'
import type { ToastItem } from '@/bridge/schemas'
import { formatDuration } from '@/bridge/mockBridge'
import { useBridge } from '@/bridge/useBridge'
import { Keycap } from '@/components/ui/Primitives'
import { OnRecordLogo } from '@/components/ui/Logo'
import { Overlay } from '@/screens/Overlay'
import { Pill } from '@/screens/Pill'
import { ToastStack } from '@/screens/Toasts'
import { TrayIconButton, TrayMenu } from '@/screens/Tray'
import { Library } from '@/screens/Library'
import { Onboarding } from '@/screens/Onboarding'
import { Settings } from '@/screens/Settings'
import {
  DeleteAllModal,
  DeleteSessionModal,
  PrivacyConsentModal,
  QuitRecordingModal
} from '@/screens/Modals'
import { OverviewBento } from './OverviewBento'

type AppView = 'overview' | 'overlay' | 'library' | 'onboarding' | 'settings'
const EASE_CALM = [0.2, 0.8, 0.2, 1] as const

export const DesktopAppPage: React.FC = () => {
  const [searchParams] = useSearchParams()
  const windowMode = searchParams.get('window')
  const { state, actions } = useBridge()
  const reducedMotion = useReducedMotion()

  const [view, setView] = useState<AppView>('overview')
  const [topSearch, setTopSearch] = useState('')
  const [trayMenuOpen, setTrayMenuOpen] = useState(false)
  const [overlayPos, setOverlayPos] = useState({ x: 0, y: 0 })
  const dragOriginRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number } | null>(
    null
  )

  // Keep view synchronized whenever bridge actions explicitly switch windows (e.g. toast Open, tray Settings)
  useEffect(() => {
    if (
      state.activeWindow === 'overview' ||
      state.activeWindow === 'library' ||
      state.activeWindow === 'onboarding' ||
      state.activeWindow === 'settings'
    ) {
      setView(state.activeWindow)
    }
  }, [state.activeWindow])

  // Transparent window styling for dedicated Electron overlay/pill windows
  useEffect(() => {
    const isTransparent = windowMode === 'overlay' || windowMode === 'pill'
    document.documentElement.classList.toggle('is-transparent-window', isTransparent)
    return () => {
      document.documentElement.classList.remove('is-transparent-window')
    }
  }, [windowMode])

  // Global keyboard shortcuts inside the interactive /app workspace
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (!e.ctrlKey || !e.altKey) return
      const key = e.key.toLowerCase()
      if (key === 'r') {
        e.preventDefault()
        actions.triggerStartStopHotkey()
      } else if (key === 'p') {
        e.preventDefault()
        actions.pauseResume()
      } else if (key === 's') {
        e.preventDefault()
        actions.stopAndSave()
      } else if (key === 'o') {
        e.preventDefault()
        actions.toggleOverlay()
      } else if (key === 'l') {
        e.preventDefault()
        actions.openLibrary()
        setView('library')
      } else if (key === 'b') {
        e.preventDefault()
        actions.addBookmark()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [actions])

  const handleToastAction = (
    toast: ToastItem,
    actionKind: 'primary' | 'secondary' | 'tertiary' = 'primary'
  ) => {
    if (actionKind === 'secondary' || actionKind === 'tertiary') {
      actions.dismissToast(toast.id)
      return
    }
    if (toast.actionType === 'open_library') {
      actions.openLibrary(toast.sessionId)
      setView('library')
    } else if (toast.actionType === 'open_settings_hotkeys') {
      actions.openSettings('hotkeys')
      setView('settings')
    } else if (toast.actionType === 'open_settings_model') {
      actions.openSettings('ai-model')
      setView('settings')
    } else if (toast.actionType === 'revert_hotkeys') {
      actions.revertHotkeys()
    } else if (toast.actionType === 'record_detected') {
      actions.startRecording()
    }
    actions.dismissToast(toast.id)
  }

  const startDrag = (e: React.PointerEvent) => {
    dragOriginRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      baseX: overlayPos.x,
      baseY: overlayPos.y
    }
    const onMove = (ev: PointerEvent) => {
      if (!dragOriginRef.current) return
      setOverlayPos({
        x: dragOriginRef.current.baseX + (ev.clientX - dragOriginRef.current.startX),
        y: dragOriginRef.current.baseY + (ev.clientY - dragOriginRef.current.startY)
      })
    }
    const onUp = () => {
      dragOriginRef.current = null
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const switchView = (next: AppView) => {
    setView(next)
    if (next === 'library' || next === 'onboarding' || next === 'settings' || next === 'overlay') {
      actions.setActiveWindow(next)
    } else {
      actions.setActiveWindow('overlay')
    }
  }

  const pendingSession =
    state.sessions.find((s) => s.id === state.pendingDeleteSessionId) ?? state.sessions[0]

  // Dedicated single-window Electron mode
  if (windowMode === 'overlay') {
    return (
      <div className="p-2 flex flex-col items-end">
        {state.recorder.minimizedToPill ? (
          <Pill
            status={state.recorder.status}
            elapsedSeconds={state.recorder.elapsedSeconds}
            offlineMode={state.settings.privacy.offlineMode}
            onRestore={actions.restoreFromPill}
          />
        ) : (
          <Overlay
            recorder={state.recorder}
            opacity={state.settings.overlay.opacity}
            textSize={state.settings.overlay.textSize}
            privacyMode={state.settings.overlay.privacyMode}
            offlineMode={state.settings.privacy.offlineMode}
            defaultSize={state.settings.overlay.defaultSize}
            onPauseResume={actions.pauseResume}
            onStopAndSave={actions.stopAndSave}
            onToggleCompact={actions.setCompact}
            onOpacityChange={actions.setOverlayOpacity}
            onTextSizeDelta={actions.adjustTextSize}
            onTextSizeReset={actions.resetTextSize}
            onMinimizeToPill={actions.minimizeToPill}
            onCopyScript={() => actions.copyConsentScript('script')}
            onSayInChat={() => actions.copyConsentScript('chat')}
            onMarkConsentNoted={actions.markConsentNoted}
            onSkipConsent={actions.skipConsentBanner}
            onOpenSettings={(tab) => actions.openSettings(tab)}
            onDismissTryItHint={actions.dismissTryItHint}
          />
        )}
      </div>
    )
  }

  if (windowMode === 'pill') {
    return (
      <div className="p-2 flex justify-end">
        <Pill
          status={state.recorder.status}
          elapsedSeconds={state.recorder.elapsedSeconds}
          offlineMode={state.settings.privacy.offlineMode}
          onRestore={actions.restoreFromPill}
        />
      </div>
    )
  }

  if (windowMode === 'library' || windowMode === 'onboarding' || windowMode === 'settings') {
    return (
      <div className="min-h-screen p-5" style={{ backgroundColor: 'var(--bg-canvas-outer)' }}>
        <div className="mx-auto max-w-6xl">
          {state.activeWindow === 'library' && (
            <Library
              sessions={state.sessions}
              selectedSessionId={state.selectedSessionId}
              onSelectSession={actions.selectSession}
              onRenameSession={actions.renameSession}
              onCopyTranscript={actions.copySessionTranscript}
              onExportSession={actions.exportSession}
              onRequestDeleteSession={(id) => actions.openModal('delete_session', id)}
            />
          )}
          {state.activeWindow === 'onboarding' && (
            <Onboarding
              step={state.onboardingStep}
              micPermission={state.settings.audio.micPermission}
              micLevel={state.recorder.micLevel}
              remoteLevel={state.recorder.remoteLevel}
              devices={state.devices}
              selectedMicId={state.settings.audio.microphoneId}
              selectedSystemId={state.settings.audio.systemAudioId}
              hotkeys={state.settings.hotkeys}
              offlineMode={state.settings.privacy.offlineMode}
              selectedModel={state.settings.aiModel.selection}
              onStepChange={actions.setOnboardingStep}
              onSkip={actions.skipOnboarding}
              onOpenWindowsMicSettings={actions.openWindowsMicSettings}
              onToggleOfflineMode={actions.toggleOfflineMode}
              onSelectModel={(model) =>
                actions.updateSettings({
                  aiModel: { ...state.settings.aiModel, selection: model, resolvedModel: model }
                })
              }
              onDone={actions.completeOnboarding}
              onAttachLiveMic={actions.attachLiveMicTest}
              onDetachLiveMic={actions.detachLiveMicTest}
            />
          )}
          {state.activeWindow === 'settings' && (
            <Settings
              activeTab={state.activeSettingsTab}
              onTabChange={(tab) => actions.openSettings(tab)}
              settings={state.settings}
              devices={state.devices}
              blockedRequests={state.recorder.blockedRequests}
              bytesSent={state.recorder.bytesSent}
              onSelectMicrophone={actions.selectMicrophone}
              onSelectSystemAudio={actions.selectSystemAudio}
              onRunSetupCheck={() => actions.openOnboarding(2)}
              onUpdateHotkey={actions.updateHotkey}
              onRevertHotkeys={actions.revertHotkeys}
              onResetHotkeys={actions.resetHotkeys}
              onUpdateSettings={actions.updateSettings}
              onToggleOfflineMode={actions.toggleOfflineMode}
              onOpenFolder={actions.openDataFolder}
              onRequestDeleteAll={() => actions.openModal('delete_all')}
            />
          )}
        </div>

        <ToastStack
          toasts={state.toasts}
          revertRemainingSec={state.settings.hotkeyRevertSeconds}
          onDismiss={actions.dismissToast}
          onAction={handleToastAction}
        />
        <DeleteSessionModal
          open={state.activeModal === 'delete_session'}
          sessionTitle={pendingSession?.title ?? 'Client sync · Dec 4'}
          sessionDuration={pendingSession?.durationLabel ?? '42:10'}
          onCancel={actions.closeModal}
          onConfirm={() => {
            if (pendingSession) actions.deleteSession(pendingSession.id)
          }}
        />
        <DeleteAllModal
          open={state.activeModal === 'delete_all'}
          onCancel={actions.closeModal}
          onConfirm={actions.deleteAllData}
        />
        <QuitRecordingModal
          open={state.activeModal === 'quit_recording'}
          onKeepRecording={actions.closeModal}
          onStopAndQuit={actions.confirmQuitStopAndSave}
        />
        <PrivacyConsentModal
          open={state.activeModal === 'privacy_consent'}
          onClose={actions.closeModal}
        />
      </div>
    )
  }

  const isRecOrPaused =
    state.recorder.status === 'recording' || state.recorder.status === 'paused'

  const railItems: Array<{
    id: AppView
    label: string
    icon: LucideIcon
  }> = [
    { id: 'overview', label: 'Overview', icon: Home },
    { id: 'overlay', label: 'Overlay', icon: Radio },
    { id: 'library', label: 'Library', icon: FolderOpen },
    { id: 'onboarding', label: 'Audio setup', icon: Mic },
    { id: 'settings', label: 'Settings', icon: SettingsIcon }
  ]

  return (
    <div
      className="min-h-screen p-3 sm:p-4 lg:p-5 pb-20"
      style={{ backgroundColor: 'var(--bg-canvas-outer)' }}
    >
      {/* Main Warm Cream Workspace Shell framed inside Stone Canvas */}
      <div
        className="mx-auto flex max-w-[1440px] flex-col lg:flex-row gap-4 rounded-3xl p-3 sm:p-5"
        style={{
          backgroundColor: 'var(--bg-app)',
          border: '1.5px solid var(--border-strong)',
          minHeight: 'calc(100vh - 88px)'
        }}
      >
        {/* LEFT FLOATING DETACHED DARK ICON NAVIGATION RAIL (#161615) */}
        <aside
          aria-label="Workspace navigation"
          className="flex flex-wrap lg:flex-nowrap lg:flex-col items-center justify-between gap-2 lg:gap-4 rounded-2xl px-2.5 py-2 lg:px-2.5 lg:py-4 shrink-0"
          style={{
            backgroundColor: 'var(--bg-dark-charcoal)',
            border: '1.5px solid var(--border-strong)',
            color: 'var(--text-on-dark)'
          }}
        >
          <div className="flex flex-wrap lg:flex-col items-center gap-1.5 sm:gap-2 lg:gap-4">
            <Link
              to="/"
              title="VaartaNotes Landing"
              aria-label="Back to landing"
              className="flex items-center justify-center p-1"
            >
              <OnRecordLogo
                size={26}
                inverted
                showRecordingDot
                status={state.recorder.status}
              />
            </Link>

            <nav className="flex flex-wrap lg:flex-col items-center gap-1 sm:gap-1.5">
              {railItems.map((item) => {
                const Icon = item.icon
                const active = view === item.id
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    title={item.label}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => switchView(item.id)}
                    whileHover={reducedMotion ? undefined : { scale: 1.06 }}
                    whileTap={reducedMotion ? undefined : { scale: 0.96 }}
                    transition={{ duration: 0.14, ease: EASE_CALM }}
                    className="onrecord-btn relative flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center"
                    style={{
                      backgroundColor: active
                        ? 'var(--accent-coral)'
                        : 'var(--bg-transparent)',
                      color: active ? 'var(--text-primary)' : 'var(--text-on-dark-muted)',
                      border: active
                        ? '1.5px solid var(--text-on-dark)'
                        : '1px solid transparent'
                    }}
                  >
                    <Icon size={16} />
                  </motion.button>
                )
              })}

              <Link
                to="/gallery"
                title="UI Gallery & Flow Map"
                aria-label="UI Gallery"
                className="onrecord-btn flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center no-underline"
                style={{ color: 'var(--text-on-dark-muted)' }}
              >
                <Layers size={16} aria-hidden="true" />
              </Link>
            </nav>
          </div>

          <div className="flex lg:flex-col items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              title="Privacy & consent…"
              aria-label="Privacy & consent"
              onClick={() => actions.openModal('privacy_consent')}
              className="onrecord-btn flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center"
              style={{ color: 'var(--accent-mint)' }}
            >
              <ShieldCheck size={15} aria-hidden="true" />
            </button>
            <Link
              to="/"
              title="Landing page"
              aria-label="Landing page"
              className="onrecord-btn hidden sm:flex h-9 w-9 items-center justify-center no-underline"
              style={{ color: 'var(--text-on-dark-muted)' }}
            >
              <Globe size={16} aria-hidden="true" />
            </Link>
            <button
              type="button"
              title="Quit VaartaNotes"
              aria-label="Quit VaartaNotes"
              onClick={actions.requestQuit}
              className="onrecord-btn flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center"
              style={{ color: 'var(--accent-coral)' }}
            >
              <Power size={15} aria-hidden="true" />
            </button>

            <div
              aria-hidden="true"
              title="Live Audio Pulse"
              className="flex h-7 w-11 shrink-0 items-end justify-between rounded-lg px-1.5 py-1"
              style={{
                backgroundColor: '#FAF8F4',
                border: '1px solid var(--border-strong)'
              }}
            >
              {[
                { w: 1.5, h: 17, d: 0 },
                { w: 2.5, h: 11, d: 0.15 },
                { w: 1.5, h: 14, d: 0.3 },
                { w: 2, h: 16, d: 0.45 },
                { w: 1.5, h: 11, d: 0.6 },
                { w: 2.5, h: 18, d: 0.75 },
                { w: 1.5, h: 13, d: 0.9 },
                { w: 2, h: 10, d: 1.05 },
                { w: 1.5, h: 15, d: 1.2 },
                { w: 2.5, h: 12, d: 1.35 }
              ].map((bar, idx) => (
                <motion.span
                  key={idx}
                  className="block shrink-0 rounded-[0.5px]"
                  style={{
                    width: `${bar.w}px`,
                    height: `${bar.h}px`,
                    backgroundColor: '#181816',
                    transformOrigin: 'bottom'
                  }}
                  animate={
                    reducedMotion
                      ? undefined
                      : {
                          scaleY:
                            state.recorder.status === 'recording'
                              ? [0.45, 1, 0.55, 0.9, 0.45]
                              : [0.65, 0.95, 0.72, 0.88, 0.65]
                        }
                  }
                  transition={
                    reducedMotion
                      ? undefined
                      : {
                          duration: state.recorder.status === 'recording' ? 1.15 : 2.4,
                          repeat: Infinity,
                          ease: 'easeInOut',
                          delay: bar.d
                        }
                  }
                />
              ))}
            </div>
          </div>
        </aside>

        {/* MAIN COLUMN: Contained Floating Pill Header + Active Workspace View */}
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          {/* FLOATING PILL TOPBAR */}
          <header
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl lg:rounded-full px-4 py-2.5"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            {/* Segmented Pill View-Switcher (Wispr Flow style: #EFECE4 track + #FFFFFF active pill) */}
            <div
              role="tablist"
              aria-label="Workspace views"
              className="relative inline-flex flex-wrap items-center gap-0.5 p-1 onrecord-pill"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              {(
                [
                  ['overview', 'Overview'],
                  ['overlay', 'Overlay'],
                  ['library', 'Library'],
                  ['onboarding', 'Onboarding'],
                  ['settings', 'Settings']
                ] as const
              ).map(([id, label]) => {
                const selected = view === id
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => switchView(id)}
                    className="relative z-10 px-3 py-1.5 text-xs font-medium onrecord-pill cursor-pointer"
                    style={{
                      color: selected ? 'var(--text-primary)' : 'var(--text-secondary)'
                    }}
                  >
                    {selected && (
                      <motion.span
                        layoutId="topbar-view-pill"
                        transition={{
                          duration: reducedMotion ? 0 : 0.16,
                          ease: [0.2, 0.8, 0.2, 1]
                        }}
                        className="absolute inset-0 -z-10 onrecord-pill"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          border: '1px solid var(--border-strong)'
                        }}
                      />
                    )}
                    {label}
                  </button>
                )
              })}
            </div>

            {/* Pill Search Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                actions.openLibrary()
                setView('library')
              }}
              className="relative hidden md:block flex-1 max-w-xs"
            >
              <Search
                size={13}
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
                aria-hidden="true"
              />
              <input
                type="text"
                value={topSearch}
                onChange={(e) => setTopSearch(e.target.value)}
                placeholder="Jump to transcript search…"
                aria-label="Jump to transcript search"
                className="w-full py-1.5 pr-4 pl-8 text-xs outline-none onrecord-pill"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)'
                }}
              />
            </form>

            {/* Right Status + Primary Lavender CTA */}
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex items-center gap-1.5 px-3 py-1.5 mono-tag onrecord-pill"
                style={{
                  backgroundColor:
                    state.recorder.status === 'recording'
                      ? 'var(--state-rec-bg)'
                      : state.recorder.status === 'paused'
                        ? 'var(--state-paused-bg)'
                        : 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  color:
                    state.recorder.status === 'recording'
                      ? 'var(--state-rec-text)'
                      : state.recorder.status === 'paused'
                        ? 'var(--state-paused)'
                        : 'var(--text-secondary)'
                }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor:
                      state.recorder.status === 'recording'
                        ? 'var(--accent-coral)'
                        : state.recorder.status === 'paused'
                          ? 'var(--accent-amber)'
                          : 'var(--text-muted)'
                  }}
                />
                <span>
                  {state.recorder.status === 'recording'
                    ? `REC ${formatDuration(state.recorder.elapsedSeconds)}`
                    : state.recorder.status === 'paused'
                      ? `PAUSED ${formatDuration(state.recorder.elapsedSeconds)}`
                      : 'IDLE'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => (isRecOrPaused ? actions.stopAndSave() : actions.startRecording())}
                className="onrecord-btn onrecord-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold"
              >
                <Radio size={13} aria-hidden="true" />
                <span>{isRecOrPaused ? 'Stop and save' : 'Start recording'}</span>
              </button>
            </div>
          </header>

          {/* ACTIVE VIEW */}
          <main className="flex-1 min-w-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={view}
                initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: EASE_CALM }}
              >
                {view === 'overview' && (
              <OverviewBento
                state={state}
                actions={actions}
                overlayPos={overlayPos}
                onDragStart={startDrag}
                onOpenLibrary={() => switchView('library')}
                onOpenLibrarySession={(id) => {
                  actions.openLibrary(id)
                  setView('library')
                }}
              />
            )}

            {view === 'library' && (
              <Library
                sessions={state.sessions}
                selectedSessionId={state.selectedSessionId}
                onSelectSession={actions.selectSession}
                onRenameSession={actions.renameSession}
                onCopyTranscript={actions.copySessionTranscript}
                onExportSession={actions.exportSession}
                onRequestDeleteSession={(id) => actions.openModal('delete_session', id)}
                initialSearchQuery={topSearch}
              />
            )}

            {view === 'onboarding' && (
              <Onboarding
                step={state.onboardingStep}
                micPermission={state.settings.audio.micPermission}
                micLevel={state.recorder.micLevel}
                remoteLevel={state.recorder.remoteLevel}
                devices={state.devices}
                selectedMicId={state.settings.audio.microphoneId}
                selectedSystemId={state.settings.audio.systemAudioId}
                hotkeys={state.settings.hotkeys}
                offlineMode={state.settings.privacy.offlineMode}
                selectedModel={state.settings.aiModel.selection}
                onStepChange={actions.setOnboardingStep}
                onSkip={actions.skipOnboarding}
                onOpenWindowsMicSettings={actions.openWindowsMicSettings}
                onToggleOfflineMode={actions.toggleOfflineMode}
                onSelectModel={(model) =>
                  actions.updateSettings({
                    aiModel: { ...state.settings.aiModel, selection: model, resolvedModel: model }
                  })
                }
                onDone={actions.completeOnboarding}
                onAttachLiveMic={actions.attachLiveMicTest}
                onDetachLiveMic={actions.detachLiveMicTest}
              />
            )}

            {view === 'settings' && (
              <Settings
                activeTab={state.activeSettingsTab}
                onTabChange={(tab) => actions.openSettings(tab)}
                settings={state.settings}
                devices={state.devices}
                blockedRequests={state.recorder.blockedRequests}
                bytesSent={state.recorder.bytesSent}
                onSelectMicrophone={actions.selectMicrophone}
                onSelectSystemAudio={actions.selectSystemAudio}
                onRunSetupCheck={() => {
                  actions.openOnboarding(2)
                  setView('onboarding')
                }}
                onUpdateHotkey={actions.updateHotkey}
                onRevertHotkeys={actions.revertHotkeys}
                onResetHotkeys={actions.resetHotkeys}
                onUpdateSettings={actions.updateSettings}
                onToggleOfflineMode={actions.toggleOfflineMode}
                onOpenFolder={actions.openDataFolder}
                onRequestDeleteAll={() => actions.openModal('delete_all')}
              />
            )}

            {view === 'overlay' && (
              <div className="space-y-4">
                <div className="onrecord-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="eyebrow-kicker">Hotkeys</span>
                    <button
                      type="button"
                      onClick={actions.triggerStartStopHotkey}
                      className="onrecord-btn onrecord-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 text-xs"
                    >
                      <Keycap combo={state.settings.hotkeys.startStop} />
                      <span>Start / stop</span>
                    </button>
                    <button
                      type="button"
                      onClick={actions.pauseResume}
                      className="onrecord-btn onrecord-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 text-xs"
                    >
                      <Keycap combo={state.settings.hotkeys.pauseResume} />
                      <span>Pause</span>
                    </button>
                    <button
                      type="button"
                      onClick={actions.addBookmark}
                      className="onrecord-btn onrecord-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 text-xs"
                    >
                      <Keycap combo={state.settings.hotkeys.addBookmark} />
                      <span>Bookmark</span>
                    </button>
                    <button
                      type="button"
                      onClick={actions.toggleOverlay}
                      className="onrecord-btn onrecord-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 text-xs"
                    >
                      <Keycap combo={state.settings.hotkeys.toggleOverlay} />
                      <span>Toggle overlay</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        actions.setFooterState(
                          state.recorder.footerState === 'no_remote_audio'
                            ? 'listening'
                            : 'no_remote_audio'
                        )
                      }
                      className="onrecord-btn onrecord-btn-secondary px-3 py-1 text-xs"
                    >
                      {state.recorder.footerState === 'no_remote_audio'
                        ? 'Clear remote warning'
                        : 'Simulate no remote audio'}
                    </button>
                    <button
                      type="button"
                      onClick={() => actions.setClickThrough(!state.recorder.clickThrough)}
                      className="onrecord-btn onrecord-btn-secondary px-3 py-1 text-xs"
                    >
                      {state.recorder.clickThrough ? 'Disable click-through' : 'Click-through'}
                    </button>
                  </div>
                </div>

                <div className="onrecord-bento-sage flex min-h-[440px] flex-col items-center justify-center p-6">
                  {state.recorder.minimizedToPill ? (
                    <Pill
                      status={state.recorder.status}
                      elapsedSeconds={state.recorder.elapsedSeconds}
                      offlineMode={state.settings.privacy.offlineMode}
                      onRestore={actions.restoreFromPill}
                    />
                  ) : state.recorder.overlayVisible ? (
                    <div
                      style={{
                        transform: `translate(${overlayPos.x}px, ${overlayPos.y}px)`
                      }}
                    >
                      <Overlay
                        recorder={state.recorder}
                        opacity={state.settings.overlay.opacity}
                        textSize={state.settings.overlay.textSize}
                        privacyMode={state.settings.overlay.privacyMode}
                        offlineMode={state.settings.privacy.offlineMode}
                        defaultSize={state.settings.overlay.defaultSize}
                        onPauseResume={actions.pauseResume}
                        onStopAndSave={actions.stopAndSave}
                        onToggleCompact={actions.setCompact}
                        onOpacityChange={actions.setOverlayOpacity}
                        onTextSizeDelta={actions.adjustTextSize}
                        onTextSizeReset={actions.resetTextSize}
                        onMinimizeToPill={actions.minimizeToPill}
                        onCopyScript={() => actions.copyConsentScript('script')}
                        onSayInChat={() => actions.copyConsentScript('chat')}
                        onMarkConsentNoted={actions.markConsentNoted}
                        onSkipConsent={actions.skipConsentBanner}
                        onOpenSettings={(tab) => {
                          actions.openSettings(tab)
                          setView('settings')
                        }}
                        onDismissTryItHint={actions.dismissTryItHint}
                        onDragHandlePointerDown={startDrag}
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={actions.toggleOverlay}
                      className="onrecord-btn onrecord-btn-primary px-4 py-2 text-xs font-semibold"
                    >
                      Show live transcript overlay (Ctrl+Alt+O)
                    </button>
                  )}
                </div>
              </div>
            )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>

      {/* Windows 11 Taskbar & System Tray Bar */}
      <div
        className="fixed right-0 bottom-0 left-0 z-40 flex items-center justify-between border-t px-4 py-2"
        style={{
          backgroundColor: 'var(--bg-app)',
          borderColor: 'var(--border-strong)'
        }}
      >
        <div className="flex items-center gap-3 text-xs">
          <span className="flex items-center gap-2 font-semibold" style={{ color: 'var(--text-primary)' }}>
            <OnRecordLogo size={18} showRecordingDot status={state.recorder.status} />
            <span>Taskbar</span>
          </span>
          <span className="hidden sm:inline" style={{ color: 'var(--text-muted)' }}>
            Left-click tray toggles overlay · Right-click opens tray menu
          </span>
        </div>

        <div className="relative flex items-center gap-2">
          {trayMenuOpen && (
            <div className="absolute right-0 bottom-11 z-50">
              <TrayMenu
                status={state.recorder.status}
                overlayVisible={state.recorder.overlayVisible}
                offlineMode={state.settings.privacy.offlineMode}
                hotkeys={state.settings.hotkeys}
                devices={state.devices}
                selectedMicId={state.settings.audio.microphoneId}
                selectedSystemId={state.settings.audio.systemAudioId}
                onStartStop={() => {
                  actions.triggerStartStopHotkey()
                  setTrayMenuOpen(false)
                }}
                onPauseResume={() => {
                  actions.pauseResume()
                  setTrayMenuOpen(false)
                }}
                onStopAndSave={() => {
                  actions.stopAndSave()
                  setTrayMenuOpen(false)
                }}
                onToggleOverlay={() => {
                  actions.toggleOverlay()
                  setTrayMenuOpen(false)
                }}
                onOpenLibrary={() => {
                  actions.openLibrary()
                  setView('library')
                  setTrayMenuOpen(false)
                }}
                onToggleOfflineMode={actions.toggleOfflineMode}
                onSelectMicrophone={actions.selectMicrophone}
                onSelectSystemAudio={actions.selectSystemAudio}
                onOpenPrivacyConsent={() => {
                  actions.openModal('privacy_consent')
                  setTrayMenuOpen(false)
                }}
                onOpenSettings={() => {
                  actions.openSettings()
                  setView('settings')
                  setTrayMenuOpen(false)
                }}
                onQuit={() => {
                  actions.requestQuit()
                  setTrayMenuOpen(false)
                }}
              />
            </div>
          )}

          <TrayIconButton
            status={state.recorder.status}
            elapsedSeconds={state.recorder.elapsedSeconds}
            offlineMode={state.settings.privacy.offlineMode}
            onLeftClick={actions.toggleOverlay}
            onRightClick={() => setTrayMenuOpen(!trayMenuOpen)}
          />

          <button
            type="button"
            onClick={() => setTrayMenuOpen(!trayMenuOpen)}
            className="onrecord-btn onrecord-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal size={12} aria-hidden="true" />
            <span>{trayMenuOpen ? 'Close menu' : 'Tray menu'}</span>
          </button>
        </div>
      </div>

      {/* Non-modal tray-anchored Toasts */}
      <ToastStack
        toasts={state.toasts}
        revertRemainingSec={state.settings.hotkeyRevertSeconds}
        onDismiss={actions.dismissToast}
        onAction={handleToastAction}
      />

      {/* Modals (Hard Rule 1: blocked while recording except quit_recording) */}
      <DeleteSessionModal
        open={state.activeModal === 'delete_session'}
        sessionTitle={pendingSession?.title ?? 'Client sync · Dec 4'}
        sessionDuration={pendingSession?.durationLabel ?? '42:10'}
        onCancel={actions.closeModal}
        onConfirm={() => {
          if (pendingSession) actions.deleteSession(pendingSession.id)
        }}
      />

      <DeleteAllModal
        open={state.activeModal === 'delete_all'}
        onCancel={actions.closeModal}
        onConfirm={actions.deleteAllData}
      />

      <QuitRecordingModal
        open={state.activeModal === 'quit_recording'}
        onKeepRecording={actions.closeModal}
        onStopAndQuit={actions.confirmQuitStopAndSave}
      />

      <PrivacyConsentModal
        open={state.activeModal === 'privacy_consent'}
        onClose={actions.closeModal}
      />
    </div>
  )
}
