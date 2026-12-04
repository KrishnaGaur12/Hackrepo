import React, { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowDown,
  Bookmark,
  Check,
  Columns2,
  EyeOff,
  GripHorizontal,
  Lock,
  Maximize2,
  Minimize2,
  Mic,
  MicOff,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Square,
  X
} from 'lucide-react'
import type {
  OverlayErrorState,
  OverlayFooterState,
  RecorderSnapshot,
  SettingsTab,
  TranscriptEntry
} from '@/bridge/schemas'
import { formatDuration } from '@/bridge/mockBridge'
import { MeterBar, Tooltip } from '@/components/ui/Primitives'

export interface OverlayProps {
  recorder: RecorderSnapshot
  opacity: number
  textSize: number
  privacyMode: boolean
  offlineMode: boolean
  defaultSize?: 'Small' | 'Default' | 'Large'
  onPauseResume: () => void
  onStopAndSave: () => void
  onToggleCompact: (compact: boolean) => void
  onOpacityChange: (opacity: number) => void
  onTextSizeDelta: (delta: number) => void
  onTextSizeReset: () => void
  onMinimizeToPill: () => void
  onCopyScript: () => void
  onSayInChat: () => void
  onMarkConsentNoted: () => void
  onSkipConsent: () => void
  onOpenSettings: (tab: SettingsTab) => void
  onDismissTryItHint?: () => void
  onDragHandlePointerDown?: (e: React.PointerEvent) => void
  className?: string
  disableAutoScroll?: boolean
}

const FOOTER_MESSAGES: Record<OverlayFooterState, string> = {
  listening: 'Listening…',
  catching_up: 'Catching up…',
  in_progress: 'Recording in progress',
  headset_tip: 'Use a headset for best accuracy',
  no_remote_audio: 'No remote audio detected. Check your output device.'
}

const ERROR_MESSAGES: Record<Exclude<OverlayErrorState, 'none'>, string> = {
  recorder_unreachable: "Can't reach the recorder. Retrying…",
  no_microphone: 'No microphone found. Plug one in or pick a device.',
  loading_model: 'Loading the transcription model… about 10 s',
  transcriber_restarted: 'Transcriber restarted. A few seconds may be missing.'
}

const WIDTH_BY_SIZE = {
  Small: 480,
  Default: 580,
  Large: 680
} as const

export const Overlay: React.FC<OverlayProps> = ({
  recorder,
  opacity,
  textSize,
  privacyMode,
  offlineMode,
  defaultSize = 'Default',
  onPauseResume,
  onStopAndSave,
  onToggleCompact,
  onOpacityChange,
  onTextSizeDelta,
  onTextSizeReset,
  onMinimizeToPill,
  onCopyScript,
  onSayInChat,
  onMarkConsentNoted,
  onSkipConsent,
  onOpenSettings,
  onDismissTryItHint,
  onDragHandlePointerDown,
  className = '',
  disableAutoScroll = false
}) => {
  const reducedMotion = useReducedMotion()
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [userScrolledUp, setUserScrolledUp] = useState(false)

  const isRecording = recorder.status === 'recording'
  const isPaused = recorder.status === 'paused'
  const isIdle = recorder.status === 'idle' || recorder.status === 'stopped'

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault()
        onTextSizeReset()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onTextSizeReset])

  useEffect(() => {
    if (disableAutoScroll || userScrolledUp || !scrollRef.current) return
    const el = scrollRef.current
    el.scrollTo({
      top: el.scrollHeight,
      behavior: reducedMotion ? 'auto' : 'smooth'
    })
  }, [recorder.liveEntries.length, recorder.compact, disableAutoScroll, userScrolledUp, reducedMotion])

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    setUserScrolledUp(distanceFromBottom > 36)
  }

  const jumpToLive = () => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTo({
      top: el.scrollHeight,
      behavior: reducedMotion ? 'auto' : 'smooth'
    })
    setUserScrolledUp(false)
  }

  const visibleEntries = recorder.compact
    ? recorder.liveEntries.slice(-2)
    : recorder.liveEntries

  const bodyOpacityFraction = Math.max(0.4, Math.min(1, opacity / 100))
  const widthPx = WIDTH_BY_SIZE[defaultSize]

  return (
    <section
      aria-label="Live transcript overlay"
      className={`relative flex flex-col overflow-hidden rounded-3xl select-none ${className}`}
      style={{
        width: '100%',
        maxWidth: `${widthPx}px`,
        border: recorder.clickThrough
          ? '1.5px dashed var(--accent-coral)'
          : '1.5px solid var(--border-strong)',
        boxShadow: 'var(--shadow-toast)',
        backgroundColor: 'var(--bg-transparent)'
      }}
    >
      {/* HEADER: Always 100% opaque dark spotlight bar (#161615 / #123524), unaffected by opacity slider */}
      <header
        className="electron-drag-region relative z-10 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
        style={{
          backgroundColor: isPaused ? 'var(--bg-dark-forest)' : 'var(--bg-dark-charcoal)',
          borderBottom: '1.5px solid var(--border-strong)',
          color: 'var(--text-on-dark)',
          transition: reducedMotion ? 'none' : 'background-color 200ms var(--ease-standard)'
        }}
      >
        <div className="electron-no-drag flex flex-wrap items-center gap-1.5 min-w-0">
          {/* State chip: icon + text (Hard Rule 4) */}
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-semibold onrecord-pill"
            style={{
              backgroundColor: isRecording
                ? 'var(--accent-coral)'
                : isPaused
                  ? 'var(--accent-amber)'
                  : 'var(--bg-dark-forest)',
              color: isRecording || isPaused ? 'var(--text-primary)' : 'var(--text-on-dark)',
              border: '1px solid var(--border-on-dark)'
            }}
          >
            {isRecording && (
              <motion.span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--text-primary)' }}
                animate={reducedMotion ? { opacity: 1 } : { opacity: [1, 0.3, 1] }}
                transition={
                  reducedMotion ? undefined : { duration: 1, repeat: Infinity, ease: 'easeInOut' }
                }
              />
            )}
            {isPaused && <Pause size={11} strokeWidth={2.5} aria-hidden="true" />}
            {isIdle && <Mic size={11} strokeWidth={2} aria-hidden="true" />}
            <span className="font-mono-tabular tracking-tight">
              {isRecording
                ? `REC ${formatDuration(recorder.elapsedSeconds)}`
                : isPaused
                  ? `PAUSED ${formatDuration(recorder.elapsedSeconds)}`
                  : 'IDLE 00:00:00'}
            </span>
          </div>

          {offlineMode && (
            <Tooltip label="Network blocked. Works with Wi-Fi off.">
              <button
                type="button"
                onClick={() => onOpenSettings('privacy-storage')}
                className="onrecord-btn inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold onrecord-pill"
                style={{
                  backgroundColor: 'var(--accent-amber)',
                  color: 'var(--text-primary)'
                }}
              >
                <ShieldCheck size={11} aria-hidden="true" />
                <span>Offline</span>
              </button>
            </Tooltip>
          )}

          <Tooltip label="Network blocked. Works with Wi-Fi off.">
            <button
              type="button"
              onClick={() => onOpenSettings('privacy-storage')}
              className="onrecord-btn inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold onrecord-pill font-mono-tabular"
              style={{
                backgroundColor: 'var(--accent-mint)',
                color: 'var(--text-primary)'
              }}
            >
              <Lock size={11} aria-hidden="true" />
              <span>{recorder.bytesSent} bytes sent</span>
            </button>
          </Tooltip>
        </div>

        {/* Right Controls */}
        <div className="electron-no-drag flex flex-wrap items-center gap-1">
          {privacyMode && (
            <Tooltip label="Hidden from screen capture">
              <button
                type="button"
                onClick={() => onOpenSettings('overlay')}
                className="onrecord-btn inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-medium onrecord-pill mr-0.5"
                style={{
                  backgroundColor: 'var(--bg-dark-forest-hover)',
                  border: '1px solid var(--border-on-dark)',
                  color: 'var(--text-on-dark)'
                }}
              >
                <EyeOff size={11} aria-hidden="true" />
                <span>Hidden from screen capture</span>
              </button>
            </Tooltip>
          )}

          <Tooltip label={isPaused ? 'Resume (Ctrl+Alt+P)' : 'Pause (Ctrl+Alt+P)'}>
            <button
              type="button"
              aria-label={isPaused ? 'Resume (Ctrl+Alt+P)' : 'Pause (Ctrl+Alt+P)'}
              onClick={onPauseResume}
              disabled={isIdle}
              className="onrecord-btn flex h-7 w-7 items-center justify-center disabled:opacity-40"
              style={{
                color: isPaused ? 'var(--accent-amber)' : 'var(--text-on-dark)'
              }}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={isPaused ? 'play' : 'pause'}
                  initial={reducedMotion ? false : { opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reducedMotion ? undefined : { opacity: 0, scale: 0.85 }}
                  transition={{ duration: reducedMotion ? 0 : 0.14 }}
                  className="flex items-center justify-center"
                >
                  {isPaused ? <Play size={14} /> : <Pause size={14} />}
                </motion.span>
              </AnimatePresence>
            </button>
          </Tooltip>

          <Tooltip label="Stop and save (Ctrl+Alt+S)">
            <button
              type="button"
              aria-label="Stop and save (Ctrl+Alt+S)"
              onClick={onStopAndSave}
              disabled={isIdle}
              className="onrecord-btn flex h-7 w-7 items-center justify-center disabled:opacity-40"
              style={{ color: 'var(--accent-coral)' }}
            >
              <Square size={12} fill="currentColor" />
            </button>
          </Tooltip>

          <Tooltip label={recorder.compact ? 'Full view' : 'Compact view'}>
            <button
              type="button"
              aria-label={recorder.compact ? 'Full view' : 'Compact view'}
              onClick={() => onToggleCompact(!recorder.compact)}
              className="onrecord-btn flex h-7 w-7 items-center justify-center"
              style={{ color: 'var(--text-on-dark)' }}
            >
              {recorder.compact ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
            </button>
          </Tooltip>

          <Tooltip label="Transcript opacity">
            <div className="flex items-center gap-1 px-1">
              <input
                type="range"
                min={40}
                max={100}
                value={opacity}
                onChange={(e) => onOpacityChange(Number(e.target.value))}
                aria-label="Transcript opacity"
                className="w-12 cursor-pointer accent-[var(--accent-mint)]"
              />
            </div>
          </Tooltip>

          <Tooltip label="Drag to move">
            <button
              type="button"
              aria-label="Drag to move"
              onPointerDown={onDragHandlePointerDown}
              className="onrecord-btn flex h-7 w-7 cursor-grab items-center justify-center active:cursor-grabbing"
              style={{ color: 'var(--text-on-dark-muted)' }}
            >
              <GripHorizontal size={14} />
            </button>
          </Tooltip>

          <Tooltip label="Minimize to pill">
            <button
              type="button"
              aria-label="Minimize to pill"
              onClick={onMinimizeToPill}
              className="onrecord-btn flex h-7 w-7 items-center justify-center"
              style={{ color: 'var(--text-on-dark)' }}
            >
              <X size={14} />
            </button>
          </Tooltip>
        </div>
      </header>

      {/* BODY: Warm cream rgba fill (NO backdrop-filter per Hard Rule 3), scaled by opacity slider */}
      <div
        className="relative flex flex-col"
        style={{
          backgroundColor: `rgba(var(--bg-overlay-rgb), ${bodyOpacityFraction})`,
          opacity: bodyOpacityFraction,
          transition: reducedMotion
            ? 'none'
            : 'height 260ms var(--ease-standard), opacity 120ms var(--ease-standard)'
        }}
      >
        <AnimatePresence>
          {recorder.startFlashVisible && (
            <motion.div
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reducedMotion ? 0.1 : 0.18 }}
              className="flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--accent-mint)',
                borderBottom: '1px solid var(--border-strong)',
                color: 'var(--text-primary)'
              }}
            >
              <Check size={13} aria-hidden="true" />
              <span>Recording started</span>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {recorder.clickThrough && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reducedMotion ? 0.1 : 0.16 }}
              className="flex items-center justify-between px-3.5 py-1.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--accent-coral-bg)',
                borderBottom: '1px dashed var(--accent-coral)',
                color: 'var(--state-rec-text)'
              }}
            >
              <span>Click-through on. Header still works.</span>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {recorder.consentBannerVisible && !recorder.compact && (
            <motion.div
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={{ duration: reducedMotion ? 0.1 : 0.2, ease: [0.2, 0.8, 0.2, 1] }}
              className="relative overflow-hidden"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderBottom: '1px solid var(--border-subtle)'
              }}
            >
              <div className="flex flex-col gap-2 px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Tell everyone you&apos;re recording.
                  </span>
                  <span className="mono-tag" style={{ color: 'var(--text-muted)' }}>
                    {recorder.consentBannerRemainingSec} s
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onCopyScript}
                    className="onrecord-btn onrecord-btn-secondary px-2.5 py-1 text-xs font-medium"
                  >
                    Copy script
                  </button>
                  <button
                    type="button"
                    onClick={onSayInChat}
                    className="onrecord-btn onrecord-btn-secondary px-2.5 py-1 text-xs font-medium"
                  >
                    Say it in chat
                  </button>
                  <button
                    type="button"
                    onClick={onMarkConsentNoted}
                    className="onrecord-btn onrecord-btn-primary px-3 py-1 text-xs font-semibold"
                  >
                    I&apos;ve told everyone
                  </button>
                  <button
                    type="button"
                    onClick={onSkipConsent}
                    className="onrecord-btn onrecord-btn-ghost px-2.5 py-1 text-xs font-medium"
                  >
                    Skip
                  </button>
                </div>
              </div>
              <div
                aria-hidden="true"
                className="h-1 w-full origin-left"
                style={{
                  backgroundColor: 'var(--accent-coral)',
                  transform: `scaleX(${Math.max(0, Math.min(1, recorder.consentBannerRemainingSec / 30))})`,
                  transition: reducedMotion ? 'none' : 'transform 1000ms linear'
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {!recorder.compact && (
          <div
            className="grid grid-cols-2 gap-3 px-3.5 py-2"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderBottom: '1px solid var(--border-subtle)'
            }}
          >
            <MeterBar
              label="You"
              level={recorder.micLevel}
              paused={isPaused || isIdle}
              colorToken="blue"
              compact
            />
            <MeterBar
              label="Remote"
              level={recorder.remoteLevel}
              paused={isPaused || isIdle}
              colorToken="teal"
              compact
            />
          </div>
        )}

        {recorder.errorState !== 'none' && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs font-medium"
            style={{
              backgroundColor:
                recorder.errorState === 'loading_model'
                  ? 'var(--accent-lavender-bg)'
                  : 'var(--accent-amber-bg)',
              borderBottom: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)'
            }}
          >
            <span className="flex items-center gap-1.5">
              {recorder.errorState === 'no_microphone' ? (
                <MicOff size={13} aria-hidden="true" />
              ) : recorder.errorState === 'transcriber_restarted' ? (
                <RefreshCw size={13} aria-hidden="true" />
              ) : (
                <AlertTriangle size={13} style={{ color: 'var(--state-paused)' }} aria-hidden="true" />
              )}
              <span>{ERROR_MESSAGES[recorder.errorState]}</span>
            </span>
            {recorder.errorState === 'no_microphone' && (
              <button
                type="button"
                onClick={() => onOpenSettings('audio')}
                className="onrecord-btn onrecord-btn-primary px-2.5 py-1 text-xs font-semibold shrink-0"
              >
                Choose device
              </button>
            )}
          </div>
        )}

        {recorder.tryItHintVisible && (
          <div
            className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs font-medium"
            style={{
              backgroundColor: 'var(--cta-lavender)',
              borderBottom: '1px solid var(--border-strong)',
              color: 'var(--text-primary)'
            }}
          >
            <span>Press Ctrl+Alt+R to start. Press Ctrl+Alt+O to hide this window.</span>
            {onDismissTryItHint && (
              <button
                type="button"
                aria-label="Dismiss hint"
                onClick={onDismissTryItHint}
                className="onrecord-btn onrecord-btn-ghost p-0.5"
              >
                <X size={12} />
              </button>
            )}
          </div>
        )}

        <div className="relative">
          <div
            ref={scrollRef}
            role="log"
            aria-live="polite"
            aria-label="Live call transcript"
            data-lenis-prevent
            onScroll={handleScroll}
            className="overflow-y-auto px-3.5 py-3 space-y-2.5"
            style={{
              maxHeight: recorder.compact ? '92px' : '244px',
              minHeight: recorder.compact ? '72px' : '168px',
              fontSize: `${textSize}px`,
              lineHeight: 1.5
            }}
          >
            {visibleEntries.length === 0 ? (
              <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Press Ctrl+Alt+R on your next call.
              </p>
            ) : (
              visibleEntries.map((entry) => (
                <TranscriptRow key={entry.id} entry={entry} reducedMotion={!!reducedMotion} />
              ))
            )}
          </div>

          <AnimatePresence>
            {userScrolledUp && !recorder.compact && (
              <motion.button
                type="button"
                onClick={jumpToLive}
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
                transition={{ duration: reducedMotion ? 0.1 : 0.16 }}
                className="onrecord-btn onrecord-btn-primary absolute right-3 bottom-3 inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold"
                style={{ boxShadow: 'var(--shadow-tactile)' }}
              >
                <ArrowDown size={12} aria-hidden="true" />
                <span>Jump to live</span>
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        <footer
          className={`flex items-center justify-between gap-2 px-3.5 py-2 text-xs ${
            recorder.footerState === 'no_remote_audio' ? 'onrecord-warning-pulse' : ''
          }`}
          style={{
            borderTop: '1px solid var(--border-subtle)',
            backgroundColor:
              recorder.footerState === 'no_remote_audio'
                ? 'var(--accent-amber-bg)'
                : 'var(--bg-elevated)',
            transition: reducedMotion ? 'none' : 'background-color 200ms var(--ease-standard)'
          }}
        >
          {recorder.footerState === 'no_remote_audio' ? (
            <button
              type="button"
              onClick={() => onOpenSettings('audio')}
              className="onrecord-btn flex items-center gap-1.5 text-left text-xs font-semibold truncate"
              style={{ color: 'var(--state-paused)' }}
            >
              <AlertTriangle size={12} className="shrink-0" aria-hidden="true" />
              <span className="truncate">{FOOTER_MESSAGES.no_remote_audio}</span>
            </button>
          ) : (
            <span className="truncate text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {FOOTER_MESSAGES[recorder.footerState]}
            </span>
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            <Tooltip label="Smaller text">
              <button
                type="button"
                aria-label="Smaller text"
                onClick={() => onTextSizeDelta(-1)}
                className="onrecord-btn onrecord-btn-ghost flex h-6 w-6 items-center justify-center"
              >
                <Minus size={11} aria-hidden="true" />
              </button>
            </Tooltip>
            <Tooltip label="Larger text (Ctrl+0 resets)">
              <button
                type="button"
                aria-label="Larger text (Ctrl+0 resets)"
                onClick={() => onTextSizeDelta(1)}
                className="onrecord-btn onrecord-btn-ghost flex h-6 w-6 items-center justify-center"
              >
                <Plus size={11} aria-hidden="true" />
              </button>
            </Tooltip>

            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={recorder.lagSeconds.toFixed(1)}
                initial={reducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={reducedMotion ? undefined : { opacity: 0 }}
                transition={{ duration: reducedMotion ? 0.05 : 0.14 }}
                className="inline-flex items-center px-2.5 py-0.5 text-xs font-medium font-mono-tabular onrecord-pill"
                style={{
                  backgroundColor:
                    recorder.lagSeconds > 3 ? 'var(--accent-amber)' : 'var(--bg-surface)',
                  border: `1px solid ${
                    recorder.lagSeconds > 3 ? 'var(--border-strong)' : 'var(--border-subtle)'
                  }`,
                  color: 'var(--text-primary)'
                }}
              >
                Lag {recorder.lagSeconds.toFixed(1)} s
              </motion.span>
            </AnimatePresence>
          </div>
        </footer>
      </div>
    </section>
  )
}

const TranscriptRow: React.FC<{ entry: TranscriptEntry; reducedMotion: boolean }> = ({
  entry,
  reducedMotion
}) => {
  if (entry.kind === 'bookmark') {
    return (
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reducedMotion ? 0 : 0.16, ease: [0.2, 0.8, 0.2, 1] }}
        className="flex items-center gap-2 py-1 text-xs font-semibold"
        style={{ color: 'var(--state-rec-text)' }}
      >
        <Bookmark size={12} aria-hidden="true" />
        <span>{entry.text}</span>
      </motion.div>
    )
  }

  if (entry.kind === 'overlap' && entry.overlapPair) {
    return (
      <motion.div
        initial={reducedMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: reducedMotion ? 0 : 0.16, ease: [0.2, 0.8, 0.2, 1] }}
        className="rounded-2xl px-3 py-2.5 space-y-1.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)'
        }}
      >
        <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
          <Columns2 size={12} aria-hidden="true" />
          <span>Overlap ⇄</span>
          <span className="font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
            {entry.overlapPair.timestamp}
          </span>
        </div>
        <div className="grid sm:grid-cols-2 gap-2">
          <div className="flex items-baseline gap-1.5">
            <SpeakerChip speaker="Remote" />
            <span style={{ color: 'var(--text-primary)' }}>{entry.overlapPair.remoteText}</span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <SpeakerChip speaker="You" />
            <span style={{ color: 'var(--text-primary)' }}>{entry.overlapPair.youText}</span>
          </div>
        </div>
      </motion.div>
    )
  }

  const isPartial = entry.kind === 'partial'
  const speaker = entry.speaker ?? 'You'

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.16, ease: [0.2, 0.8, 0.2, 1] }}
      className="flex items-baseline gap-2"
    >
      <SpeakerChip speaker={speaker} />
      <span
        className="font-mono-tabular text-xs font-medium shrink-0"
        style={{ color: 'var(--text-muted)' }}
      >
        {entry.timestamp}
      </span>
      <span
        style={{
          color: isPartial ? 'var(--text-muted)' : 'var(--text-primary)',
          fontStyle: isPartial ? 'italic' : 'normal',
          transition: reducedMotion ? 'none' : 'color 150ms var(--ease-standard)'
        }}
      >
        {entry.text}
      </span>
    </motion.div>
  )
}

export const SpeakerChip: React.FC<{ speaker: 'You' | 'Remote' }> = ({ speaker }) => {
  const isYou = speaker === 'You'
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 text-xs font-semibold shrink-0 onrecord-pill"
      style={{
        backgroundColor: isYou ? 'var(--bg-dark-forest)' : 'var(--accent-coral-bg)',
        border: `1px solid ${isYou ? 'var(--border-strong)' : 'var(--accent-coral-border)'}`,
        color: isYou ? 'var(--text-on-dark)' : 'var(--state-rec-text)'
      }}
    >
      {speaker}
    </span>
  )
}
