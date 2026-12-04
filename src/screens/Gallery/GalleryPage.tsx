import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Play } from 'lucide-react'
import {
  DEFAULT_SETTINGS,
  GALLERY_ALL_TOASTS,
  GALLERY_OPTIONAL_AUTODETECT_TOAST,
  SAMPLE_DEVICES,
  SAMPLE_LIVE_ENTRIES,
  SAMPLE_SESSIONS
} from '@/bridge/sampleData'
import type { RecorderSnapshot, SettingsTab } from '@/bridge/schemas'
import { useBridge } from '@/bridge/useBridge'
import { OnRecordLogo } from '@/components/ui/Logo'
import { Overlay } from '@/screens/Overlay'
import { Pill } from '@/screens/Pill'
import { ToastCard } from '@/screens/Toasts'
import { TrayIconButton, TrayMenu } from '@/screens/Tray'
import { ExportDialog, Library } from '@/screens/Library'
import { Onboarding } from '@/screens/Onboarding'
import { Settings } from '@/screens/Settings'
import {
  DeleteAllModal,
  DeleteSessionModal,
  PrivacyConsentModal,
  QuitRecordingModal
} from '@/screens/Modals'
import { MermaidFlowDiagram } from './MermaidFlowDiagram'
import { ClickMapSection } from './ClickMapSection'

const noop = () => {}

export const GalleryPage: React.FC = () => {
  const { state, actions } = useBridge()
  const [activeSettingsTabPreview, setActiveSettingsTabPreview] = useState<SettingsTab>('audio')

  useEffect(() => {
    const hash = window.location.hash
    if (!hash) return
    const timer = window.setTimeout(() => {
      const target = document.querySelector(hash)
      if (target) {
        target.scrollIntoView({ behavior: 'auto', block: 'start' })
      }
    }, 250)
    return () => window.clearTimeout(timer)
  }, [])

  const baseRec: RecorderSnapshot = {
    ...state.recorder,
    status: 'recording',
    elapsedSeconds: 751,
    consentBannerVisible: true,
    consentBannerRemainingSec: 22,
    startFlashVisible: false,
    tryItHintVisible: false,
    errorState: 'none',
    footerState: 'listening',
    lagSeconds: 1.2,
    liveEntries: SAMPLE_LIVE_ENTRIES
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: 'var(--bg-canvas-outer)' }}>
      {/* Top Floating Pill Gallery Bar */}
      <header className="sticky top-0 z-40 px-4 pt-3 pb-2" style={{ backgroundColor: 'var(--bg-canvas-outer)' }}>
        <div
          className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 rounded-2xl xl:rounded-full px-4 py-2"
          style={{
            backgroundColor: 'var(--bg-app)',
            border: '1.5px solid var(--border-strong)'
          }}
        >
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="onrecord-btn onrecord-btn-secondary inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium no-underline"
            >
              <ArrowLeft size={13} aria-hidden="true" />
              <span>Landing</span>
            </Link>
            <div className="flex items-center gap-2">
              <OnRecordLogo size={20} />
              <h1 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                OnRecord Desktop — UI Gallery, Flow Map &amp; Click Map
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 text-xs">
            {[
              ['#gallery-overlay', 'Overlay'],
              ['#gallery-pill', 'Pill'],
              ['#gallery-tray', 'Tray'],
              ['#gallery-toasts', 'Toasts'],
              ['#gallery-library', 'Library'],
              ['#gallery-onboarding', 'Onboarding'],
              ['#gallery-settings', 'Settings'],
              ['#gallery-modals', 'Modals'],
              ['#gallery-flow', 'Flow diagram'],
              ['#gallery-clickmap', 'Click map']
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="onrecord-btn onrecord-btn-secondary px-2.5 py-1 text-xs font-medium no-underline"
              >
                {label}
              </a>
            ))}
            <Link
              to="/app"
              className="onrecord-btn onrecord-btn-primary inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold no-underline"
            >
              <Play size={11} aria-hidden="true" />
              <span>Interactive app</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-16 px-5 py-8">
        {/* 1. OVERLAY VARIANTS */}
        <section id="gallery-overlay" className="scroll-mt-32 space-y-4">
          <SectionHeader
            eyebrow="Live capture surface"
            title="Overlay"
            subtitle="Transparent rgba window (no backdrop-filter). Dark charcoal header stays 100% solid while opacity slider (40–100%) affects body only."
          />

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <VariantFrame label="Recording · Consent banner (30 s) · Overlap · Bookmark · Partial">
              <Overlay
                recorder={baseRec}
                opacity={88}
                textSize={14}
                privacyMode
                offlineMode
                onPauseResume={actions.pauseResume}
                onStopAndSave={actions.stopAndSave}
                onToggleCompact={noop}
                onOpacityChange={noop}
                onTextSizeDelta={noop}
                onTextSizeReset={noop}
                onMinimizeToPill={noop}
                onCopyScript={() => actions.copyConsentScript('script')}
                onSayInChat={() => actions.copyConsentScript('chat')}
                onMarkConsentNoted={noop}
                onSkipConsent={noop}
                onOpenSettings={noop}
                disableAutoScroll
              />
            </VariantFrame>

            <VariantFrame label="Start flash (1.5 s) · Paused forest header · Meters at 2 px">
              <Overlay
                recorder={{
                  ...baseRec,
                  status: 'paused',
                  consentBannerVisible: false,
                  startFlashVisible: true,
                  footerState: 'in_progress'
                }}
                opacity={88}
                textSize={14}
                privacyMode
                offlineMode
                onPauseResume={noop}
                onStopAndSave={noop}
                onToggleCompact={noop}
                onOpacityChange={noop}
                onTextSizeDelta={noop}
                onTextSizeReset={noop}
                onMinimizeToPill={noop}
                onCopyScript={noop}
                onSayInChat={noop}
                onMarkConsentNoted={noop}
                onSkipConsent={noop}
                onOpenSettings={noop}
                disableAutoScroll
              />
            </VariantFrame>

            <VariantFrame label="Compact view · 40% body opacity (header remains 100% solid)">
              <Overlay
                recorder={{
                  ...baseRec,
                  compact: true,
                  consentBannerVisible: false,
                  footerState: 'headset_tip'
                }}
                opacity={40}
                textSize={14}
                privacyMode
                offlineMode
                onPauseResume={noop}
                onStopAndSave={noop}
                onToggleCompact={noop}
                onOpacityChange={noop}
                onTextSizeDelta={noop}
                onTextSizeReset={noop}
                onMinimizeToPill={noop}
                onCopyScript={noop}
                onSayInChat={noop}
                onMarkConsentNoted={noop}
                onSkipConsent={noop}
                onOpenSettings={noop}
                disableAutoScroll
              />
            </VariantFrame>

            <VariantFrame label="Click-through badge · Warning footer · Lag > 3 s amber">
              <Overlay
                recorder={{
                  ...baseRec,
                  clickThrough: true,
                  consentBannerVisible: false,
                  footerState: 'no_remote_audio',
                  lagSeconds: 3.8,
                  remoteLevel: 0
                }}
                opacity={88}
                textSize={14}
                privacyMode
                offlineMode
                onPauseResume={noop}
                onStopAndSave={noop}
                onToggleCompact={noop}
                onOpacityChange={noop}
                onTextSizeDelta={noop}
                onTextSizeReset={noop}
                onMinimizeToPill={noop}
                onCopyScript={noop}
                onSayInChat={noop}
                onMarkConsentNoted={noop}
                onSkipConsent={noop}
                onOpenSettings={noop}
                disableAutoScroll
              />
            </VariantFrame>

            <VariantFrame label="Error states: No microphone found + Try it hint + Lock note">
              <div className="space-y-4">
                <Overlay
                  recorder={{
                    ...baseRec,
                    status: 'idle',
                    consentBannerVisible: false,
                    tryItHintVisible: true,
                    errorState: 'no_microphone',
                    liveEntries: []
                  }}
                  opacity={88}
                  textSize={14}
                  privacyMode
                  offlineMode
                  onPauseResume={noop}
                  onStopAndSave={noop}
                  onToggleCompact={noop}
                  onOpacityChange={noop}
                  onTextSizeDelta={noop}
                  onTextSizeReset={noop}
                  onMinimizeToPill={noop}
                  onCopyScript={noop}
                  onSayInChat={noop}
                  onMarkConsentNoted={noop}
                  onSkipConsent={noop}
                  onOpenSettings={noop}
                  disableAutoScroll
                />
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Lock note: Overlay hides when Windows locks and returns on unlock if you&apos;re still recording.
                </p>
              </div>
            </VariantFrame>

            <VariantFrame label="Recovery states: Unreachable, Loading model (10 s), Transcriber restarted">
              <div className="space-y-3">
                {(
                  [
                    'recorder_unreachable',
                    'loading_model',
                    'transcriber_restarted'
                  ] as const
                ).map((err) => (
                  <Overlay
                    key={err}
                    recorder={{
                      ...baseRec,
                      compact: true,
                      consentBannerVisible: false,
                      errorState: err,
                      footerState: 'catching_up'
                    }}
                    opacity={88}
                    textSize={14}
                    privacyMode={false}
                    offlineMode
                    onPauseResume={noop}
                    onStopAndSave={noop}
                    onToggleCompact={noop}
                    onOpacityChange={noop}
                    onTextSizeDelta={noop}
                    onTextSizeReset={noop}
                    onMinimizeToPill={noop}
                    onCopyScript={noop}
                    onSayInChat={noop}
                    onMarkConsentNoted={noop}
                    onSkipConsent={noop}
                    onOpenSettings={noop}
                    disableAutoScroll
                  />
                ))}
              </div>
            </VariantFrame>
          </div>
        </section>

        {/* 2. PILL VARIANTS */}
        <section id="gallery-pill" className="scroll-mt-32 space-y-4">
          <SectionHeader
            eyebrow="Minimized state"
            title="Pill"
            subtitle="Shown when the overlay is closed during an active session. Click or press chevron to restore."
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <VariantFrame label="Recording pill">
              <Pill status="recording" elapsedSeconds={751} offlineMode onRestore={noop} />
            </VariantFrame>
            <VariantFrame label="Paused pill">
              <Pill status="paused" elapsedSeconds={751} offlineMode onRestore={noop} />
            </VariantFrame>
          </div>
        </section>

        {/* 3. TRAY VARIANTS */}
        <section id="gallery-tray" className="scroll-mt-32 space-y-4">
          <SectionHeader
            eyebrow="System integration"
            title="Tray"
            subtitle="Windows 11 system tray icons with exact tooltips, context menu, and audio device submenus."
          />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
            <VariantFrame label="Tray icon states + tooltips">
              <div className="flex flex-col gap-3 items-start">
                <TrayIconButton
                  status="idle"
                  elapsedSeconds={0}
                  offlineMode
                  onLeftClick={noop}
                  onRightClick={noop}
                />
                <TrayIconButton
                  status="recording"
                  elapsedSeconds={751}
                  offlineMode
                  onLeftClick={noop}
                  onRightClick={noop}
                />
                <TrayIconButton
                  status="paused"
                  elapsedSeconds={751}
                  offlineMode
                  onLeftClick={noop}
                  onRightClick={noop}
                />
              </div>
            </VariantFrame>

            <VariantFrame label="Tray context menu + Microphone submenu">
              <TrayMenu
                status="recording"
                overlayVisible
                offlineMode
                hotkeys={DEFAULT_SETTINGS.hotkeys}
                devices={SAMPLE_DEVICES}
                selectedMicId="mic-jabra"
                selectedSystemId="sys-jabra"
                defaultOpenSubmenu="mic"
                onStartStop={noop}
                onPauseResume={noop}
                onStopAndSave={noop}
                onToggleOverlay={noop}
                onOpenLibrary={noop}
                onToggleOfflineMode={noop}
                onSelectMicrophone={noop}
                onSelectSystemAudio={noop}
                onOpenPrivacyConsent={noop}
                onOpenSettings={noop}
                onQuit={noop}
              />
            </VariantFrame>

            <VariantFrame label="Tray context menu + System audio submenu">
              <TrayMenu
                status="idle"
                overlayVisible={false}
                offlineMode
                hotkeys={DEFAULT_SETTINGS.hotkeys}
                devices={SAMPLE_DEVICES}
                selectedMicId="mic-jabra"
                selectedSystemId="sys-jabra"
                defaultOpenSubmenu="system"
                onStartStop={noop}
                onPauseResume={noop}
                onStopAndSave={noop}
                onToggleOverlay={noop}
                onOpenLibrary={noop}
                onToggleOfflineMode={noop}
                onSelectMicrophone={noop}
                onSelectSystemAudio={noop}
                onOpenPrivacyConsent={noop}
                onOpenSettings={noop}
                onQuit={noop}
              />
            </VariantFrame>
          </div>
        </section>

        {/* 4. TOASTS */}
        <section id="gallery-toasts" className="scroll-mt-32 space-y-4">
          <SectionHeader
            eyebrow="Non-modal alerts"
            title="Toasts"
            subtitle="Tray-anchored notifications. Max 3 stacked, 5 s auto-dismiss (8 s deletion receipt, 60 s revert ring)."
          />
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {GALLERY_ALL_TOASTS.map((toast) => (
              <ToastCard
                key={toast.id}
                toast={toast}
                revertRemainingSec={52}
                staticPreview
              />
            ))}
            <div className="space-y-2">
              <span
                className="mono-tag inline-block px-2.5 py-0.5 onrecord-pill"
                style={{
                  backgroundColor: 'var(--accent-amber)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-strong)'
                }}
              >
                Gallery-only variant (hidden unless auto-detect is built)
              </span>
              <ToastCard toast={GALLERY_OPTIONAL_AUTODETECT_TOAST} staticPreview />
            </div>
          </div>
        </section>

        {/* 5. LIBRARY */}
        <section id="gallery-library" className="scroll-mt-32 space-y-4">
          <SectionHeader
            eyebrow="2-column split panel"
            title="Library"
            subtitle="Deep forest-green selector list with coral active indicator, warm cream detail view, wavesurfer player, and export warning."
          />

          <VariantFrame label="Populated Library · Search 'phase' · You/Remote channel toggle">
            <Library
              sessions={SAMPLE_SESSIONS}
              selectedSessionId="session-client-sync"
              onSelectSession={noop}
              onRenameSession={noop}
              onCopyTranscript={noop}
              onExportSession={async () => ({ exportedPath: '', cloudSynced: false })}
              onRequestDeleteSession={noop}
              initialSearchQuery="phase"
              disableWaveformAutoLoad
            />
          </VariantFrame>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <VariantFrame label="No matches state ('pricing 2')">
              <Library
                sessions={SAMPLE_SESSIONS}
                selectedSessionId={null}
                onSelectSession={noop}
                onRenameSession={noop}
                onCopyTranscript={noop}
                onExportSession={async () => ({ exportedPath: '', cloudSynced: false })}
                onRequestDeleteSession={noop}
                initialSearchQuery="pricing 2"
                disableWaveformAutoLoad
              />
            </VariantFrame>

            <VariantFrame label="Empty Library state + Export cloud-sync dialog">
              <div className="space-y-4">
                <Library
                  sessions={[]}
                  selectedSessionId={null}
                  onSelectSession={noop}
                  onRenameSession={noop}
                  onCopyTranscript={noop}
                  onExportSession={async () => ({ exportedPath: '', cloudSynced: false })}
                  onRequestDeleteSession={noop}
                  disableWaveformAutoLoad
                />
                <div className="onrecord-card-tactile p-5 space-y-2">
                  <p className="font-serif-editorial text-xl" style={{ color: 'var(--text-primary)' }}>
                    Export to this folder?
                  </p>
                  <p className="font-mono-tabular text-xs" style={{ color: 'var(--text-secondary)' }}>
                    C:\Users\Aarav\OneDrive\Documents\client-sync.md
                  </p>
                  <p className="text-xs font-medium" style={{ color: 'var(--state-paused)' }}>
                    This folder looks cloud-synced. Your transcript will be copied to OneDrive.
                  </p>
                  <div className="flex gap-2 pt-2">
                    <span className="onrecord-btn onrecord-btn-primary px-3.5 py-1.5 text-xs font-semibold">
                      Choose another folder
                    </span>
                    <span className="onrecord-btn onrecord-btn-secondary px-3.5 py-1.5 text-xs font-medium">
                      Export anyway
                    </span>
                  </div>
                </div>
                <ExportDialog
                  open={false}
                  exportPath="C:\\Users\\Aarav\\OneDrive\\Documents\\client-sync.md"
                  onChooseAnotherFolder={noop}
                  onExportAnyway={noop}
                  onClose={noop}
                />
              </div>
            </VariantFrame>
          </div>
        </section>

        {/* 6. ONBOARDING */}
        <section id="gallery-onboarding" className="scroll-mt-32 space-y-4">
          <SectionHeader
            eyebrow="First-run setup"
            title="Onboarding"
            subtitle="3-step setup wizard: Welcome, live audio check (Granted & Blocked states), and local benchmark + consent + hotkeys."
          />
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <VariantFrame label="Step 1 of 3 — Welcome">
              <Onboarding
                step={1}
                micPermission="granted"
                micLevel={0.4}
                remoteLevel={0.35}
                devices={SAMPLE_DEVICES}
                selectedMicId="mic-jabra"
                selectedSystemId="sys-jabra"
                hotkeys={DEFAULT_SETTINGS.hotkeys}
                offlineMode
                selectedModel="base.en"
                onStepChange={noop}
                onSkip={noop}
                onOpenWindowsMicSettings={noop}
                onToggleOfflineMode={noop}
                onSelectModel={noop}
                onDone={noop}
              />
            </VariantFrame>

            <VariantFrame label="Step 2 of 3 — Audio check (Granted + Audio detected)">
              <Onboarding
                step={2}
                micPermission="granted"
                micLevel={0.62}
                remoteLevel={0.48}
                devices={SAMPLE_DEVICES}
                selectedMicId="mic-jabra"
                selectedSystemId="sys-jabra"
                hotkeys={DEFAULT_SETTINGS.hotkeys}
                offlineMode
                selectedModel="base.en"
                initialAudioDetected
                onStepChange={noop}
                onSkip={noop}
                onOpenWindowsMicSettings={noop}
                onToggleOfflineMode={noop}
                onSelectModel={noop}
                onDone={noop}
              />
            </VariantFrame>

            <VariantFrame label="Step 2 of 3 — Microphone access Blocked">
              <Onboarding
                step={2}
                micPermission="blocked"
                micLevel={0}
                remoteLevel={0.38}
                devices={SAMPLE_DEVICES}
                selectedMicId="mic-jabra"
                selectedSystemId="sys-jabra"
                hotkeys={DEFAULT_SETTINGS.hotkeys}
                offlineMode
                selectedModel="base.en"
                onStepChange={noop}
                onSkip={noop}
                onOpenWindowsMicSettings={noop}
                onToggleOfflineMode={noop}
                onSelectModel={noop}
                onDone={noop}
              />
            </VariantFrame>

            <VariantFrame label="Step 3 of 3 — Private by default (Benchmark complete)">
              <Onboarding
                step={3}
                micPermission="granted"
                micLevel={0.4}
                remoteLevel={0.35}
                devices={SAMPLE_DEVICES}
                selectedMicId="mic-jabra"
                selectedSystemId="sys-jabra"
                hotkeys={DEFAULT_SETTINGS.hotkeys}
                offlineMode
                selectedModel="base.en"
                initialBenchmarkComplete
                onStepChange={noop}
                onSkip={noop}
                onOpenWindowsMicSettings={noop}
                onToggleOfflineMode={noop}
                onSelectModel={noop}
                onDone={noop}
              />
            </VariantFrame>
          </div>
        </section>

        {/* 7. SETTINGS */}
        <section id="gallery-settings" className="scroll-mt-32 space-y-4">
          <SectionHeader
            eyebrow="Configuration"
            title="Settings"
            subtitle="All 5 tabs: Audio, Hotkeys, Overlay, AI model, and Privacy & storage (including Gallery-only Encrypt my data variant)."
          />
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <VariantFrame label="Interactive Settings (switch tabs)">
              <Settings
                activeTab={activeSettingsTabPreview}
                onTabChange={setActiveSettingsTabPreview}
                settings={state.settings}
                devices={SAMPLE_DEVICES}
                blockedRequests={state.recorder.blockedRequests}
                bytesSent={0}
                onSelectMicrophone={actions.selectMicrophone}
                onSelectSystemAudio={actions.selectSystemAudio}
                onRunSetupCheck={noop}
                onUpdateHotkey={actions.updateHotkey}
                onRevertHotkeys={actions.revertHotkeys}
                onResetHotkeys={actions.resetHotkeys}
                onUpdateSettings={actions.updateSettings}
                onToggleOfflineMode={actions.toggleOfflineMode}
                onOpenFolder={actions.openDataFolder}
                onRequestDeleteAll={noop}
              />
            </VariantFrame>

            <VariantFrame label="Privacy & storage + Gallery-only Encrypt my data variant">
              <Settings
                activeTab="privacy-storage"
                onTabChange={noop}
                settings={{
                  ...DEFAULT_SETTINGS,
                  privacy: {
                    ...DEFAULT_SETTINGS.privacy,
                    encryptDataBuilt: true,
                    encryptDataEnabled: true,
                    encryptProgress: 64
                  }
                }}
                devices={SAMPLE_DEVICES}
                blockedRequests={14}
                bytesSent={0}
                onSelectMicrophone={noop}
                onSelectSystemAudio={noop}
                onRunSetupCheck={noop}
                onUpdateHotkey={() => ({ conflictWith: null })}
                onRevertHotkeys={noop}
                onResetHotkeys={noop}
                onUpdateSettings={noop}
                onToggleOfflineMode={noop}
                onOpenFolder={noop}
                onRequestDeleteAll={noop}
                showEncryptVariant
              />
            </VariantFrame>
          </div>
        </section>

        {/* 8. MODALS */}
        <section id="gallery-modals" className="scroll-mt-32 space-y-4">
          <SectionHeader
            eyebrow="Protected dialogs"
            title="Modals"
            subtitle="Never shown while recording except 'Recording is in progress' quit confirm."
          />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <DeleteSessionModal
              open
              inline
              sessionTitle="Client sync · Dec 4"
              sessionDuration="42:10"
              onCancel={noop}
              onConfirm={noop}
            />
            <DeleteAllModal open inline onCancel={noop} onConfirm={noop} />
            <QuitRecordingModal open inline onKeepRecording={noop} onStopAndQuit={noop} />
            <PrivacyConsentModal open inline onClose={noop} />
          </div>
        </section>

        {/* 9. MERMAID FLOW DIAGRAM */}
        <section id="gallery-flow" className="scroll-mt-32">
          <MermaidFlowDiagram />
        </section>

        {/* 10. CLICK MAP */}
        <section id="gallery-clickmap" className="scroll-mt-32">
          <ClickMapSection />
        </section>
      </main>
    </div>
  )
}

const SectionHeader: React.FC<{ eyebrow: string; title: string; subtitle: string }> = ({
  eyebrow,
  title,
  subtitle
}) => (
  <div>
    <span className="eyebrow-kicker">{eyebrow}</span>
    <h2
      className="font-serif-editorial mt-0.5 text-3xl font-normal"
      style={{ color: 'var(--text-primary)' }}
    >
      {title}
    </h2>
    <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
      {subtitle}
    </p>
  </div>
)

const VariantFrame: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children
}) => (
  <div className="onrecord-card-tactile p-5 space-y-3">
    <p className="eyebrow-kicker">{label}</p>
    {children}
  </div>
)
