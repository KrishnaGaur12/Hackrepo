import React from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowUpRight,
  Bookmark,
  CheckCircle2,
  Clock,
  FileAudio,
  Lock,
  Mic,
  Radio,
  RotateCcw,
  ShieldAlert
} from 'lucide-react'
import type { BridgeStatePayload, Session } from '@/bridge/schemas'
import type { OnRecordBridge } from '@/bridge/mockBridge'
import { Keycap } from '@/components/ui/Primitives'
import { Overlay } from '@/screens/Overlay'
import { Pill } from '@/screens/Pill'

interface OverviewBentoProps {
  state: BridgeStatePayload
  actions: OnRecordBridge
  overlayPos: { x: number; y: number }
  onDragStart: (e: React.PointerEvent) => void
  onOpenLibrarySession: (sessionId: string) => void
  onOpenLibrary: () => void
}

const CHART_POINTS = [
  { label: 'Mon', min: 18, pill: '18m', x: 24, y: 112 },
  { label: 'Tue', min: 32, pill: '32m', x: 96, y: 82 },
  { label: 'Wed', min: 24, pill: '24m', x: 168, y: 98 },
  { label: 'Thu', min: 58, pill: '58m', x: 240, y: 34 },
  { label: 'Fri', min: 31, pill: '31m', x: 312, y: 78 },
  { label: 'Today', min: 42, pill: '42m', x: 384, y: 52 }
] as const

const EASE_CALM = [0.2, 0.8, 0.2, 1] as const

export const OverviewBento: React.FC<OverviewBentoProps> = ({
  state,
  actions,
  overlayPos,
  onDragStart,
  onOpenLibrarySession,
  onOpenLibrary
}) => {
  const reducedMotion = useReducedMotion()
  const totalMinutes = Math.round(
    state.sessions.reduce((acc, s) => acc + s.durationSeconds, 0) / 60
  )

  return (
    <div className="space-y-5">
      {/* Row 1: Editorial Greeting + Quick Hotkeys */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="eyebrow-kicker">
            Dec 4, 2026 · On this laptop · {state.recorder.bytesSent} bytes sent
          </p>
          <h1
            className="font-serif-editorial mt-1 text-3xl sm:text-4xl font-normal leading-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            Good afternoon, <em>Aarav</em>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={actions.triggerStartStopHotkey}
            className="onrecord-btn onrecord-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
          >
            <Keycap combo={state.settings.hotkeys.startStop} />
            <span>Start / stop</span>
          </button>
          <button
            type="button"
            onClick={actions.pauseResume}
            className="onrecord-btn onrecord-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
          >
            <Keycap combo={state.settings.hotkeys.pauseResume} />
            <span>Pause</span>
          </button>
          <button
            type="button"
            onClick={actions.addBookmark}
            className="onrecord-btn onrecord-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
          >
            <Keycap combo={state.settings.hotkeys.addBookmark} />
            <span>Bookmark</span>
          </button>
          <button
            type="button"
            onClick={actions.resetMockScript}
            className="onrecord-btn onrecord-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
          >
            <RotateCcw size={12} aria-hidden="true" />
            <span>Replay sample call</span>
          </button>
        </div>
      </div>

      {/* Row 2: 3 Tactile KPI Blocks + 1 Dark Spotlight Chart Card */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.05fr_1.15fr] gap-5">
        {/* Left: Compact Bento KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 xl:grid-cols-2 gap-4">
          {/* KPI 1: Sage-beige card */}
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: 0.03, ease: EASE_CALM }}
            whileHover={reducedMotion ? undefined : { y: -2 }}
            className="onrecord-bento-sage flex flex-col justify-between p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="eyebrow-kicker">Saved calls</span>
              <span
                className="inline-flex h-6 w-6 items-center justify-center rounded-full"
                style={{
                  backgroundColor: 'var(--accent-coral)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-strong)'
                }}
              >
                <FileAudio size={12} aria-hidden="true" />
              </span>
            </div>
            <div className="my-3 flex items-baseline gap-2">
              <span
                className="font-serif-editorial text-4xl font-normal leading-none"
                style={{ color: 'var(--text-primary)' }}
              >
                {state.sessions.length}
              </span>
              <span className="mono-tag" style={{ color: 'var(--text-muted)' }}>
                {totalMinutes} min
              </span>
            </div>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Audio &amp; transcripts stored in %APPDATA%\OnRecord
            </p>
          </motion.div>

          {/* KPI 2: Lavender-accented white card */}
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: 0.08, ease: EASE_CALM }}
            whileHover={reducedMotion ? undefined : { y: -2 }}
            className="onrecord-card-tactile flex flex-col justify-between p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="eyebrow-kicker">Network shield</span>
              <span
                className="mono-tag px-2 py-0.5 onrecord-pill"
                style={{
                  backgroundColor: 'var(--accent-mint)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-strong)'
                }}
              >
                0 B sent
              </span>
            </div>
            <div className="my-3 flex items-baseline gap-2">
              <span
                className="font-serif-editorial text-4xl font-normal leading-none font-mono-tabular"
                style={{ color: 'var(--text-primary)' }}
              >
                {state.recorder.blockedRequests}
              </span>
              <span className="mono-tag" style={{ color: 'var(--text-muted)' }}>
                Blocked
              </span>
            </div>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              {state.settings.privacy.offlineMode
                ? 'Offline mode active. Requests blocked locally.'
                : 'Offline mode off. Switch on to block outbound calls.'}
            </p>
          </motion.div>

          {/* KPI 3: Deep Forest Green spotlight KPI spanning 2 cols on xl */}
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: 0.13, ease: EASE_CALM }}
            whileHover={reducedMotion ? undefined : { y: -2 }}
            className="onrecord-bento-forest sm:col-span-1 xl:col-span-2 flex flex-wrap items-center justify-between gap-4 p-5"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className="eyebrow-kicker"
                  style={{ color: 'var(--text-on-dark-muted)' }}
                >
                  Local transcriber
                </span>
                <span
                  className="mono-tag px-2 py-0.5 onrecord-pill"
                  style={{
                    backgroundColor: 'var(--accent-amber)',
                    color: 'var(--text-primary)'
                  }}
                >
                  {state.recorder.status === 'recording' ? 'Live' : state.recorder.status}
                </span>
              </div>
              <div className="flex items-baseline gap-3">
                <span
                  className="font-serif-editorial text-3xl sm:text-4xl font-normal"
                  style={{ color: 'var(--accent-mint)' }}
                >
                  Lag {state.recorder.lagSeconds.toFixed(1)} s
                </span>
                <span className="mono-tag" style={{ color: 'var(--text-on-dark)' }}>
                  {state.settings.aiModel.resolvedModel} · English
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => actions.openSettings('ai-model')}
              className="onrecord-btn onrecord-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
            >
              <span>Model settings</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </button>
          </motion.div>
        </div>

        {/* Right: Dark Spotlight Chart Card (#161615, rounded-3xl) */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.1, ease: EASE_CALM }}
          className="onrecord-bento-dark flex flex-col justify-between p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span
                className="eyebrow-kicker"
                style={{ color: 'var(--text-on-dark-muted)' }}
              >
                Local transcription volume
              </span>
              <div className="mt-1.5 flex items-baseline gap-2.5">
                <span
                  className="font-serif-editorial text-4xl font-normal leading-none"
                  style={{ color: 'var(--accent-mint)' }}
                >
                  {totalMinutes} min
                </span>
                <span
                  className="mono-tag px-2 py-0.5 onrecord-pill"
                  style={{
                    backgroundColor: 'var(--accent-mint-bg)',
                    border: '1px solid var(--accent-mint-border)',
                    color: 'var(--accent-mint)'
                  }}
                >
                  0.21× real time
                </span>
              </div>
            </div>

            <span
              className="mono-tag px-3 py-1 onrecord-pill"
              style={{
                border: '1px solid var(--border-on-dark)',
                color: 'var(--text-on-dark-muted)'
              }}
            >
              Last 6 sessions
            </span>
          </div>

          {/* Smooth Spline SVG Chart with Floating Pill Value Callouts (no heavy gridlines) */}
          <div className="relative my-4">
            <svg
              viewBox="0 0 408 145"
              className="w-full h-36 overflow-visible"
              role="img"
              aria-label="Weekly local transcription trend"
            >
              <motion.path
                d="M 24 112 C 52 112, 68 82, 96 82 C 124 82, 140 98, 168 98 C 196 98, 212 34, 240 34 C 268 34, 284 78, 312 78 C 340 78, 356 52, 384 52"
                fill="none"
                stroke="var(--accent-mint)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray="480"
                initial={reducedMotion ? false : { strokeDashoffset: 480, opacity: 0.35 }}
                animate={{ strokeDashoffset: 0, opacity: 1 }}
                transition={{ duration: 0.85, ease: EASE_CALM }}
              />
              {CHART_POINTS.map((pt, idx) => {
                const isLast = idx === CHART_POINTS.length - 1
                return (
                  <motion.g
                    key={pt.label}
                    initial={reducedMotion ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: 0.2 + idx * 0.07, ease: EASE_CALM }}
                  >
                    {isLast && !reducedMotion && (
                      <motion.circle
                        cx={pt.x}
                        cy={pt.y}
                        r={10}
                        fill="none"
                        stroke="var(--accent-mint)"
                        strokeWidth="1.5"
                        animate={{ scale: [0.8, 1.35], opacity: [0.6, 0] }}
                        transition={{ duration: 2.2, repeat: Infinity, ease: EASE_CALM }}
                        style={{ transformOrigin: `${pt.x}px ${pt.y}px` }}
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isLast ? 5.5 : 3.5}
                      fill={isLast ? 'var(--accent-mint)' : 'var(--bg-dark-charcoal)'}
                      stroke="var(--accent-mint)"
                      strokeWidth="2"
                    />
                    <rect
                      x={pt.x - 18}
                      y={pt.y - 25}
                      width="36"
                      height="17"
                      rx="8.5"
                      fill={isLast ? 'var(--accent-mint)' : 'var(--bg-dark-forest)'}
                      stroke="var(--border-on-dark)"
                      strokeWidth="1"
                    />
                    <text
                      x={pt.x}
                      y={pt.y - 13.5}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontFamily="var(--font-mono)"
                      fontWeight="600"
                      fill={isLast ? 'var(--text-primary)' : 'var(--text-on-dark)'}
                    >
                      {pt.pill}
                    </text>
                    <text
                      x={pt.x}
                      y="138"
                      textAnchor="middle"
                      fontSize="10"
                      fontFamily="var(--font-sans)"
                      fill="var(--text-on-dark-muted)"
                    >
                      {pt.label}
                    </text>
                  </motion.g>
                )
              })}
            </svg>
          </div>

          {/* Mini Bar Sparklines Row */}
          <div
            className="grid grid-cols-3 gap-4 pt-4"
            style={{ borderTop: '1px solid var(--border-on-dark)' }}
          >
            <MiniSparkMetric
              label="You (Mic)"
              value="54%"
              color="var(--accent-mint)"
              heights={[38, 56, 72, 48, 86, 68, 92]}
              reducedMotion={Boolean(reducedMotion)}
            />
            <MiniSparkMetric
              label="Remote"
              value="46%"
              color="var(--cta-lavender)"
              heights={[62, 44, 78, 84, 52, 64, 70]}
              reducedMotion={Boolean(reducedMotion)}
            />
            <MiniSparkMetric
              label="Blocked"
              value={`${state.recorder.blockedRequests} req`}
              color="var(--accent-coral)"
              heights={[28, 42, 36, 65, 58, 72, 82]}
              reducedMotion={Boolean(reducedMotion)}
            />
          </div>
        </motion.div>
      </div>

      {/* Row 3: Spaced Pill-Bordered Session Rows + Live Interactive Overlay Stage */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.15fr_1fr] gap-5 items-start">
        {/* Recent Sessions as spaced pill-bordered row cards */}
        <section className="onrecord-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="eyebrow-kicker">Call archive</span>
              <h2
                className="font-serif-editorial text-2xl font-normal"
                style={{ color: 'var(--text-primary)' }}
              >
                Recent <em>sessions</em>
              </h2>
            </div>

            <button
              type="button"
              onClick={onOpenLibrary}
              className="onrecord-btn onrecord-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
            >
              <span>Open library</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-2.5">
            {state.sessions.length === 0 ? (
              <div className="onrecord-bento-sage p-6 text-center space-y-2">
                <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                  No sessions yet
                </p>
                <p className="text-xs flex items-center justify-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                  <span>Press</span>
                  <Keycap combo="Ctrl+Alt+R" />
                  <span>on your next call.</span>
                </p>
              </div>
            ) : (
              state.sessions.map((session, index) => (
                <SessionRowPill
                  key={session.id}
                  session={session}
                  accentIndex={index}
                  reducedMotion={Boolean(reducedMotion)}
                  onOpen={() => onOpenLibrarySession(session.id)}
                />
              ))
            )}
          </div>
        </section>

        {/* Live Overlay & Pill Stage */}
        <section className="onrecord-bento-sage p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="eyebrow-kicker">Live capture window</span>
              <h2
                className="font-serif-editorial text-2xl font-normal"
                style={{ color: 'var(--text-primary)' }}
              >
                Floating <em>overlay</em>
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  actions.setFooterState(
                    state.recorder.footerState === 'no_remote_audio'
                      ? 'listening'
                      : 'no_remote_audio'
                  )
                }
                className="onrecord-btn onrecord-btn-secondary px-2.5 py-1 text-xs font-medium"
              >
                {state.recorder.footerState === 'no_remote_audio'
                  ? 'Clear warning'
                  : 'Test remote warning'}
              </button>
              <button
                type="button"
                onClick={() => actions.setClickThrough(!state.recorder.clickThrough)}
                className="onrecord-btn onrecord-btn-secondary px-2.5 py-1 text-xs font-medium"
              >
                {state.recorder.clickThrough ? 'Click-through on' : 'Click-through'}
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center pt-1">
            {state.recorder.minimizedToPill ? (
              <div className="py-12">
                <Pill
                  status={state.recorder.status}
                  elapsedSeconds={state.recorder.elapsedSeconds}
                  offlineMode={state.settings.privacy.offlineMode}
                  onRestore={actions.restoreFromPill}
                />
              </div>
            ) : state.recorder.overlayVisible ? (
              <div
                className="w-full flex justify-center"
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
                  onOpenSettings={(tab) => actions.openSettings(tab)}
                  onDismissTryItHint={actions.dismissTryItHint}
                  onDragHandlePointerDown={onDragStart}
                  disableAutoScroll
                />
              </div>
            ) : (
              <div className="py-12 text-center space-y-3">
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Overlay hidden. Press <Keycap combo="Ctrl+Alt+O" /> or click below to bring it back.
                </p>
                <button
                  type="button"
                  onClick={actions.toggleOverlay}
                  className="onrecord-btn onrecord-btn-primary px-4 py-2 text-xs font-semibold"
                >
                  Show live transcript
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

const MiniSparkMetric: React.FC<{
  label: string
  value: string
  color: string
  heights: number[]
  reducedMotion: boolean
}> = ({ label, value, color, heights, reducedMotion }) => (
  <div className="space-y-1.5">
    <div className="flex items-end gap-1 h-7" aria-hidden="true">
      {heights.map((h, i) => (
        <motion.span
          key={i}
          className="w-1.5 rounded-full origin-bottom"
          initial={reducedMotion ? false : { scaleY: 0 }}
          animate={{ scaleY: 1 }}
          transition={{ duration: 0.3, delay: 0.22 + i * 0.03, ease: EASE_CALM }}
          style={{
            height: `${Math.max(20, h)}%`,
            backgroundColor: color,
            opacity: 0.45 + (i / heights.length) * 0.55
          }}
        />
      ))}
    </div>
    <div className="flex items-baseline justify-between gap-1">
      <span className="text-xs" style={{ color: 'var(--text-on-dark-muted)' }}>
        {label}
      </span>
      <span className="mono-tag" style={{ color: 'var(--text-on-dark)' }}>
        {value}
      </span>
    </div>
  </div>
)

const SessionRowPill: React.FC<{
  session: Session
  accentIndex: number
  reducedMotion: boolean
  onOpen: () => void
}> = ({ session, accentIndex, reducedMotion, onOpen }) => {
  const badgeBg =
    accentIndex % 3 === 0
      ? 'var(--cta-lavender)'
      : accentIndex % 3 === 1
        ? 'var(--accent-mint)'
        : 'var(--accent-amber)'

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, delay: 0.1 + accentIndex * 0.05, ease: EASE_CALM }}
      whileHover={reducedMotion ? undefined : { y: -2 }}
      className="onrecord-row-pill flex flex-wrap items-center justify-between gap-3 px-4 py-3"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
          style={{
            backgroundColor: badgeBg,
            border: '1.5px solid var(--border-strong)',
            color: 'var(--text-primary)'
          }}
        >
          {session.hasBookmarks ? (
            <Bookmark size={15} aria-hidden="true" />
          ) : (
            <Mic size={15} aria-hidden="true" />
          )}
        </span>

        <div className="min-w-0">
          <p className="truncate text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            {session.title}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
            <span className="inline-flex items-center gap-1">
              <Clock size={11} aria-hidden="true" />
              {session.dateLabel}
            </span>
            <span className="mono-tag">{session.durationLabel}</span>
            <span className="mono-tag">{session.model}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {session.consentNoted ? (
          <span
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium onrecord-pill"
            style={{
              backgroundColor: 'var(--state-offline-bg)',
              color: 'var(--bg-dark-forest)',
              border: '1px solid var(--state-offline-border)'
            }}
          >
            <CheckCircle2 size={11} aria-hidden="true" />
            <span>Consent noted</span>
          </span>
        ) : (
          <span
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium onrecord-pill"
            style={{
              backgroundColor: 'var(--accent-amber-bg)',
              color: 'var(--state-paused)',
              border: '1px solid var(--accent-amber-border)'
            }}
          >
            <ShieldAlert size={11} aria-hidden="true" />
            <span>No consent noted</span>
          </span>
        )}

        <button
          type="button"
          onClick={onOpen}
          className="onrecord-btn onrecord-btn-dark px-3.5 py-1.5 text-xs font-medium"
        >
          Open
        </button>
      </div>
    </motion.div>
  )
}

export { Radio, Lock }
