import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ExternalLink,
  Keyboard,
  Lock,
  Pause,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
  WifiOff
} from 'lucide-react'
import { BRAND, SAMPLE_LIVE_ENTRIES } from '@/bridge/sampleData'
import { useBridge } from '@/bridge/useBridge'
import { DownloadMenuButton, type DownloadPlatform } from '@/components/ui/DownloadMenuButton'
import { Keycap } from '@/components/ui/Primitives'
import { Overlay, SpeakerChip } from '@/screens/Overlay'
import { HeroWaveformRibbon } from './HeroWaveformRibbon'
import { LandingFooter, LandingNav } from './LandingNavFooter'

const WORKS_WITH = [
  'Zoom',
  'Microsoft Teams',
  'Google Meet',
  'Webex',
  'Phone on speaker'
] as const

const DEMO_CHAPTERS = [
  {
    sec: 0,
    label: '0:00 · Wi-Fi turned off',
    detail: 'Windows Wi-Fi disconnected. Offline mode active; outbound traffic blocked at 0 bytes sent.'
  },
  {
    sec: 42,
    label: '0:42 · Press Ctrl+Alt+R',
    detail: 'Overlay opens in the corner without stealing focus from Zoom. Consent reminder displays for 30 s.'
  },
  {
    sec: 94,
    label: '1:34 · Overlap & live transcript',
    detail: 'Both speakers transcribed on this laptop at Lag 1.2 s with You and Remote labeled separately.'
  },
  {
    sec: 140,
    label: '2:20 · Search & jump in Library',
    detail: 'Searching "phase two" or pric* jumps directly to 12:02 in the saved session.'
  },
  {
    sec: 170,
    label: '2:50 · Delete with receipt',
    detail: 'Deleting removes audio, transcript and search entries and logs a timestamped receipt.'
  }
] as const

const BARCODE_WEIGHTS = [2, 4, 1, 3, 2, 1, 4, 2, 3, 1, 2, 4, 2, 1, 3, 2, 4, 1, 2, 3]
const EASE_CALM = [0.2, 0.8, 0.2, 1] as const

export const LandingPage: React.FC = () => {
  const { state, actions } = useBridge()
  const reducedMotion = useReducedMotion()
  const [downloadNotice, setDownloadNotice] = useState<DownloadPlatform | null>(null)
  const [demoPlaying, setDemoPlaying] = useState(false)
  const [demoSecond, setDemoSecond] = useState(94)
  const [loopStep, setLoopStep] = useState(7)
  const [cascadeHover, setCascadeHover] = useState(false)
  const [voicesHover, setVoicesHover] = useState(false)

  useEffect(() => {
    const id = window.setInterval(() => {
      setLoopStep((prev) => (prev >= SAMPLE_LIVE_ENTRIES.length ? 3 : prev + 1))
    }, 2400)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (!demoPlaying) return
    const id = window.setInterval(() => {
      setDemoSecond((prev) => (prev >= 180 ? 0 : prev + 1))
    }, 1000)
    return () => window.clearInterval(id)
  }, [demoPlaying])

  const heroRecorder = {
    ...state.recorder,
    liveEntries: SAMPLE_LIVE_ENTRIES.slice(0, loopStep)
  }

  const activeChapter =
    [...DEMO_CHAPTERS].reverse().find((c) => demoSecond >= c.sec) ?? DEMO_CHAPTERS[0]

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-canvas-outer)' }}>
      <LandingNav onDownloadClick={(platform) => setDownloadNotice(platform ?? 'windows')} />

      <main className="flex-1 px-4 py-4">
        <div
          className="mx-auto max-w-6xl space-y-14 rounded-[28px] p-5 sm:p-8 lg:p-10 overflow-x-clip"
          style={{
            backgroundColor: 'var(--bg-app)',
            border: '1px solid var(--border-strong)'
          }}
        >
          {/* HERO: Musmentor-inspired 2-column Bento Collage (Left) + Display Copy & Joined Pill CTA + Split Stat Card (Right) */}
          <section className="relative overflow-x-clip pt-2">
            <div className="relative z-30 grid grid-cols-1 lg:grid-cols-[0.98fr_1.05fr] items-stretch gap-8">
            {/* LEFT: 2x2 Architectural Bento Collage */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Sub-column 1: Cascading Card + Session Ticket Card */}
              <div className="flex flex-col gap-4">
                {/* Top-Left Card: 5+ Call apps supported + cascaded dark tiles */}
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.26, delay: 0.04, ease: EASE_CALM }}
                  onMouseEnter={() => setCascadeHover(true)}
                  onMouseLeave={() => setCascadeHover(false)}
                  className="flex flex-col overflow-hidden rounded-3xl"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    border: '1px solid var(--border-strong)'
                  }}
                >
                  <div className="flex items-start justify-between p-4">
                    <div>
                      <p className="text-3xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                        5+
                      </p>
                      <p className="mt-0.5 text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                        Call apps supported
                      </p>
                    </div>
                    <Link
                      to="/app"
                      aria-label="Open live workspace"
                      className="onrecord-btn flex h-9 w-9 items-center justify-center no-underline"
                      style={{
                        backgroundColor: 'var(--cta-lavender)',
                        border: '1px solid var(--border-strong)',
                        color: 'var(--text-primary)'
                      }}
                    >
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                  </div>

                  {/* Shaded lower inset with cascading stacked dark cards */}
                  <div
                    className="relative flex h-28 items-center justify-center overflow-hidden"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderTop: '1px solid var(--border-strong)'
                    }}
                  >
                    <div className="relative h-14 w-28">
                      {[0, 1, 2, 3, 4].map((layer) => {
                        const tx = cascadeHover ? -54 + layer * 16 : -36 + layer * 10
                        const rot = cascadeHover ? -30 + layer * 6 : -24 + layer * 4
                        return (
                          <motion.span
                            key={layer}
                            aria-hidden="true"
                            className="absolute top-1/2 left-1/2 h-11 w-11 rounded-md"
                            animate={{
                              x: `${tx}%`,
                              y: '-50%',
                              rotate: rot,
                              skewX: -8
                            }}
                            transition={{ duration: reducedMotion ? 0 : 0.24, ease: EASE_CALM }}
                            style={{
                              backgroundColor: 'var(--bg-dark-charcoal)',
                              opacity: 0.16 + layer * 0.2
                            }}
                          />
                        )
                      })}
                    </div>
                  </div>
                </motion.div>

                {/* Bottom-Left Card: Session Ticket Card ("Client sync") */}
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, delay: 0.12, ease: EASE_CALM }}
                  className="flex flex-1 flex-col justify-between overflow-hidden rounded-3xl"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    border: '1px solid var(--border-strong)'
                  }}
                >
                  <div
                    className="p-4 space-y-3"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h2
                        className="text-xl font-medium leading-tight"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        Client sync
                      </h2>
                      <span
                        className="mono-tag shrink-0 px-2.5 py-0.5 onrecord-pill"
                        style={{
                          backgroundColor: 'var(--cta-lavender)',
                          border: '1px solid var(--border-strong)',
                          color: 'var(--text-primary)'
                        }}
                      >
                        0 B
                      </span>
                    </div>

                    <div className="flex items-end justify-between gap-2">
                      <p className="text-xs leading-snug" style={{ color: 'var(--text-secondary)' }}>
                        Aarav and Meera · Live local transcript with base.en.
                      </p>
                      <div className="text-right shrink-0">
                        <p className="font-mono-tabular text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                          42:10
                        </p>
                        <p className="font-mono-tabular text-xs" style={{ color: 'var(--text-muted)' }}>
                          base.en
                        </p>
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex items-center justify-between px-4 py-2 text-xs font-medium"
                    style={{
                      borderTop: '1px solid var(--border-strong)',
                      borderBottom: '1px solid var(--border-strong)',
                      color: 'var(--text-secondary)'
                    }}
                  >
                    <span>Dec 4, 2026</span>
                    <span className="font-mono-tabular">14:02</span>
                  </div>

                  <div className="flex items-end justify-between gap-3 p-4">
                    <div>
                      <p
                        className="font-mono-tabular text-2xl font-semibold leading-none"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        12:31
                      </p>
                      <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                        Lag {state.recorder.lagSeconds.toFixed(1)} s
                      </p>
                    </div>

                    {/* Geometric Audio Waveform Barcode */}
                    <div className="flex h-10 items-end gap-0.5" aria-hidden="true">
                      {BARCODE_WEIGHTS.map((w, idx) => (
                        <motion.span
                          key={idx}
                          className="origin-bottom block"
                          animate={
                            reducedMotion
                              ? undefined
                              : {
                                  scaleY: [0.68, 1, 0.74]
                                }
                          }
                          transition={
                            reducedMotion
                              ? undefined
                              : {
                                  duration: 2.1 + (idx % 4) * 0.35,
                                  repeat: Infinity,
                                  repeatType: 'mirror',
                                  ease: EASE_CALM,
                                  delay: idx * 0.05
                                }
                          }
                          style={{
                            width: `${w}px`,
                            height: idx % 3 === 0 ? '38px' : idx % 2 === 0 ? '28px' : '34px',
                            backgroundColor: 'var(--border-strong)'
                          }}
                        />
                      ))}
                    </div>
                  </div>
                </motion.div>
              </div>

              {/* Sub-column 2: Proof Pill + Both Voices Card + Terracotta Medallion Card */}
              <div className="flex flex-col gap-4">
                {/* Top Proof Pill: 5 terracotta diamonds + "0 B sent" */}
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, delay: 0.08, ease: EASE_CALM }}
                  className="flex items-center justify-between gap-2 rounded-full px-3.5 py-2"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    border: '1px solid var(--border-strong)'
                  }}
                >
                  <div className="flex items-center gap-1" aria-hidden="true">
                    {[0, 1, 2, 3, 4].map((d) => (
                      <DiamondGlyph key={d} size={13} />
                    ))}
                  </div>
                  <span className="mono-tag font-semibold" style={{ color: 'var(--text-primary)' }}>
                    0 bytes sent
                  </span>
                </motion.div>

                {/* Middle Card: Overlapping Speaker/App Circles + "Both voices" */}
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.26, delay: 0.14, ease: EASE_CALM }}
                  onMouseEnter={() => setVoicesHover(true)}
                  onMouseLeave={() => setVoicesHover(false)}
                  className="rounded-3xl p-4 space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-strong)'
                  }}
                >
                  <div className="flex items-center -space-x-2">
                    {[
                      { label: 'You', bg: 'var(--bg-dark-forest)', fg: 'var(--text-on-dark)' },
                      { label: 'Rem', bg: 'var(--accent-coral)', fg: 'var(--text-on-dark)' },
                      { label: 'Zm', bg: 'var(--cta-lavender)', fg: 'var(--text-primary)' },
                      { label: 'Mt', bg: 'var(--bg-dark-charcoal)', fg: 'var(--accent-mint)' }
                    ].map((badge, idx) => (
                      <motion.span
                        key={badge.label}
                        animate={
                          reducedMotion
                            ? undefined
                            : {
                                x: voicesHover ? idx * 5 : 0,
                                y: voicesHover ? (idx % 2 === 0 ? -2 : 0) : 0
                              }
                        }
                        transition={{ duration: 0.2, ease: EASE_CALM }}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full font-mono-tabular text-[10px] font-semibold tracking-tight"
                        style={{
                          backgroundColor: badge.bg,
                          color: badge.fg,
                          border: '1.5px solid var(--border-strong)'
                        }}
                      >
                        {badge.label}
                      </motion.span>
                    ))}
                  </div>

                  <div>
                    <h2 className="text-xl font-medium" style={{ color: 'var(--text-primary)' }}>
                      Both voices
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Records your microphone and meeting audio together as separate You and Remote tracks.
                    </p>
                  </div>
                </motion.div>

                {/* Bottom Tall Medallion Card: Burnt Terracotta Circle + Mini Live Overlay */}
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, delay: 0.2, ease: EASE_CALM }}
                  className="flex flex-1 flex-col justify-between gap-3 rounded-3xl p-4"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-strong)'
                  }}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                      Live overlay
                    </span>
                    <span className="font-mono-tabular tracking-widest" style={{ color: 'var(--text-primary)' }}>
                      •••
                    </span>
                  </div>

                  <div className="flex items-center justify-center py-1">
                    <div
                      className="flex h-36 w-36 flex-col items-center justify-center gap-2 rounded-full p-3 text-center"
                      style={{
                        backgroundColor: 'var(--accent-coral)',
                        border: '1px solid var(--border-strong)'
                      }}
                    >
                      <div
                        className="w-full rounded-xl px-2.5 py-2 text-left"
                        style={{
                          backgroundColor: 'var(--bg-dark-charcoal)',
                          border: '1px solid var(--border-strong)',
                          color: 'var(--text-on-dark)'
                        }}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono-tabular">
                          <span style={{ color: 'var(--accent-coral)' }}>● REC</span>
                          <span style={{ color: 'var(--accent-mint)' }}>OFFLINE</span>
                        </div>
                        <p className="mt-1 text-[10px] leading-tight" style={{ color: 'var(--text-on-dark)' }}>
                          Phase two is a fixed fee of…
                        </p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h2 className="text-xl font-medium" style={{ color: 'var(--text-primary)' }}>
                      Read it live
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Never steals focus. Hidden from screen sharing.
                    </p>
                  </div>
                </motion.div>
              </div>
            </div>

            {/* RIGHT: Editorial Display Headline + Joined Pill CTAs + Split 2-Col Stat Card */}
            <div className="flex flex-col justify-between gap-8 lg:pl-3">
              <motion.div
                initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: 0.06, ease: EASE_CALM }}
                className="space-y-6 pt-1"
              >
                <span className="eyebrow-kicker block">
                  Windows 10 &amp; 11 · Local call transcription
                </span>

                <h1
                  className="font-serif-editorial text-5xl sm:text-6xl font-normal leading-[1.03]"
                  style={{ color: 'var(--text-primary)' }}
                >
                  On the record.{' '}
                  <span className="inline-flex items-center gap-2 flex-wrap">
                    <span>
                      <em>Off the cloud.</em>
                    </span>
                    {/* Overlapping Terracotta + Champagne Dual Emblem */}
                    <span className="inline-flex items-center -space-x-2 align-middle" aria-hidden="true">
                      <span
                        className="inline-block h-7 w-7 rounded-full"
                        style={{
                          backgroundColor: 'var(--accent-coral)',
                          border: '1px solid var(--border-strong)'
                        }}
                      />
                      <span
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full"
                        style={{
                          backgroundColor: 'var(--cta-lavender)',
                          border: '1px solid var(--border-strong)',
                          color: 'var(--text-primary)'
                        }}
                      >
                        <motion.span
                          className="inline-flex items-center justify-center"
                          animate={reducedMotion ? undefined : { rotate: 360 }}
                          transition={
                            reducedMotion
                              ? undefined
                              : { duration: 14, repeat: Infinity, ease: 'linear' }
                          }
                        >
                          <Sparkles size={12} />
                        </motion.span>
                      </span>
                    </span>
                  </span>
                </h1>

                <p
                  className="max-w-lg text-sm sm:text-base leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {BRAND.pitch}
                </p>

                {/* Signature Bridged / Joined Pill CTA Group */}
                <div className="inline-flex flex-wrap items-center">
                  <DownloadMenuButton
                    variant="dark"
                    align="left"
                    onSelectPlatform={(platform) => setDownloadNotice(platform)}
                  />

                  {/* Waist connector bridge */}
                  <span
                    aria-hidden="true"
                    className="hidden sm:inline-block h-4 w-3 -mx-0.5"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderTop: '1px solid var(--border-strong)',
                      borderBottom: '1px solid var(--border-strong)'
                    }}
                  />

                  <a
                    href="#demo"
                    className="onrecord-btn inline-flex items-center gap-2.5 px-5 py-2.5 text-xs sm:text-sm font-medium no-underline"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-strong)',
                      color: 'var(--text-primary)'
                    }}
                  >
                    <span>Watch the 3-minute demo</span>
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-full"
                      style={{
                        backgroundColor: 'var(--bg-dark-charcoal)',
                        color: 'var(--text-on-dark)'
                      }}
                    >
                      <Play size={10} fill="currentColor" aria-hidden="true" />
                    </span>
                  </a>
                </div>

                {downloadNotice && (
                  <div
                    role="status"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-strong)'
                    }}
                  >
                    <span style={{ color: 'var(--text-primary)' }}>
                      {downloadNotice === 'windows'
                        ? 'Downloading vaartanotes-desktop.exe (Windows 10/11). You can also try the live workspace or gallery below.'
                        : `${downloadNotice === 'mac' ? 'Mac' : 'Linux'} desktop packages are coming soon. Download the Windows .exe or try the live workspace now.`}
                    </span>
                    <div className="flex items-center gap-2">
                      <Link
                        to="/app"
                        className="onrecord-btn onrecord-btn-primary px-3 py-1.5 text-xs font-semibold no-underline"
                      >
                        Open interactive app
                      </Link>
                      <Link
                        to="/gallery"
                        className="onrecord-btn onrecord-btn-secondary px-3 py-1.5 text-xs font-medium no-underline"
                      >
                        View gallery
                      </Link>
                    </div>
                  </div>
                )}

                <p className="mono-tag" style={{ color: 'var(--text-muted)' }}>
                  Windows 10 and 11 · Works offline · No account
                </p>
              </motion.div>

              {/* Bottom Right Split Dual-Stat Bento Card (like 12k+ | 34k card) */}
              <motion.div
                initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: 0.16, ease: EASE_CALM }}
                className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x rounded-3xl overflow-hidden"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  border: '1px solid var(--border-strong)',
                  borderColor: 'var(--border-strong)'
                }}
              >
                <div className="p-5 space-y-3" style={{ borderColor: 'var(--border-strong)' }}>
                  <div className="flex items-center gap-2.5">
                    <DiamondGlyph size={14} />
                    <span className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
                  </div>
                  <div>
                    <p
                      className="font-serif-editorial text-4xl font-normal"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      0 B
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Bytes sent off this laptop across every recorded session and transcript search.
                    </p>
                  </div>
                </div>

                <div className="p-5 space-y-3" style={{ borderColor: 'var(--border-strong)' }}>
                  <div className="flex items-center gap-2.5">
                    <DiamondGlyph size={14} />
                    <span className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
                    <span
                      className="mono-tag px-2.5 py-0.5 onrecord-pill"
                      style={{
                        border: '1px solid var(--border-strong)',
                        color: 'var(--text-primary)',
                        backgroundColor: 'var(--bg-surface)'
                      }}
                    >
                      offline
                    </span>
                  </div>
                  <div>
                    <p
                      className="font-serif-editorial text-4xl font-normal font-mono-tabular"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {state.recorder.blockedRequests}+
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Outbound network requests blocked locally while transcribing live calls.
                    </p>
                  </div>
                </div>
              </motion.div>
            </div>
            </div>

            {/* Bottom Hero Full-Bleed Curved Speech Path + Central Waveform Pill */}
            <HeroWaveformRibbon />
          </section>

          {/* WORKS WITH STRIP */}
          <motion.section
            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.24, ease: EASE_CALM }}
            className="onrecord-bento-sage flex flex-wrap items-center justify-between gap-4 px-6 py-4"
          >
            <span className="eyebrow-kicker">Works with</span>
            <div className="flex flex-wrap items-center gap-2">
              {WORKS_WITH.map((app) => (
                <span
                  key={app}
                  className="px-3.5 py-1 text-xs font-medium onrecord-pill"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    border: '1px solid var(--border-strong)',
                    color: 'var(--text-primary)'
                  }}
                >
                  {app}
                </span>
              ))}
            </div>
          </motion.section>

          {/* INTERACTIVE LIVE OVERLAY SHOWCASE */}
          <motion.section
            initial={reducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.28, ease: EASE_CALM }}
            className="grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] items-center gap-8"
          >
            <div className="space-y-4">
              <span className="eyebrow-kicker block">Live capture preview</span>
              <h2
                className="font-serif-editorial text-3xl sm:text-4xl font-normal"
                style={{ color: 'var(--text-primary)' }}
              >
                Interactive transcript <em>on your screen</em>
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Try pausing, toggling compact mode, dragging the body opacity slider, or copying the consent script directly on the live overlay.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link
                  to="/app"
                  className="onrecord-btn onrecord-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold no-underline"
                >
                  <span>Open full workspace</span>
                  <ArrowUpRight size={13} aria-hidden="true" />
                </Link>
                <Link
                  to="/gallery"
                  className="onrecord-btn onrecord-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium no-underline"
                >
                  <span>Browse all states</span>
                </Link>
              </div>
            </div>

            <div className="flex justify-center lg:justify-end">
              <Overlay
                recorder={heroRecorder}
                opacity={state.settings.overlay.opacity}
                textSize={state.settings.overlay.textSize}
                privacyMode={state.settings.overlay.privacyMode}
                offlineMode={state.settings.privacy.offlineMode}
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
                disableAutoScroll
              />
            </div>
          </motion.section>

          {/* HOW IT WORKS */}
          <section id="how" className="scroll-mt-24 space-y-6">
            <div>
              <span className="eyebrow-kicker">Workflow</span>
              <h2
                className="font-serif-editorial mt-1 text-3xl sm:text-4xl font-normal"
                style={{ color: 'var(--text-primary)' }}
              >
                Three steps. No setup <em>per call.</em>
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  step: '01',
                  title: 'Press Ctrl+Alt+R',
                  body: 'One hotkey starts recording, whatever app the call is in.',
                  artifact: <Keycap combo="Ctrl+Alt+R" />
                },
                {
                  step: '02',
                  title: 'Read it live',
                  body: 'A small window shows who said what, as they say it.',
                  artifact: (
                    <div className="flex items-center gap-1.5">
                      <SpeakerChip speaker="Remote" />
                      <SpeakerChip speaker="You" />
                    </div>
                  )
                },
                {
                  step: '03',
                  title: 'Find it later',
                  body: "Search every call you've recorded and jump to the exact moment.",
                  artifact: (
                    <span className="mono-tag" style={{ color: 'var(--state-rec-text)' }}>
                      pric* · 12:02
                    </span>
                  )
                }
              ].map((item, idx) => (
                <motion.div
                  key={item.step}
                  initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.24, delay: idx * 0.06, ease: EASE_CALM }}
                  whileHover={reducedMotion ? undefined : { y: -2 }}
                  className="onrecord-card-tactile flex flex-col justify-between gap-4 p-6"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-serif-editorial text-3xl" style={{ color: 'var(--text-muted)' }}>
                      {item.step}
                    </span>
                    {item.artifact}
                  </div>
                  <div>
                    <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {item.body}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          </section>

          {/* FEATURES (6 CARDS) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <FeatureCard
              index={0}
              reducedMotion={Boolean(reducedMotion)}
              title="Both sides of the call"
              body="Records your microphone and your meeting audio together, including speakers."
              chip={
                <span className="mono-tag" style={{ color: 'var(--text-muted)' }}>
                  You + Meeting audio
                </span>
              }
            />
            <FeatureCard
              index={1}
              reducedMotion={Boolean(reducedMotion)}
              title="Live transcript overlay"
              body="Stays readable over your call, never steals focus and hides from screen sharing."
              chip={
                <span className="mono-tag" style={{ color: 'var(--text-muted)' }}>
                  40–100% body opacity
                </span>
              }
            />
            <FeatureCard
              index={2}
              reducedMotion={Boolean(reducedMotion)}
              title="You and Remote, labeled"
              body="Each voice stays clearly tagged with timestamps and overlap markers."
              chip={
                <div className="flex items-center gap-1.5">
                  <SpeakerChip speaker="You" />
                  <SpeakerChip speaker="Remote" />
                </div>
              }
            />
            <FeatureCard
              index={3}
              reducedMotion={Boolean(reducedMotion)}
              title="Search your calls"
              body="Filter across sessions with exact phrases and prefix queries like pric*."
              chip={
                <span
                  className="mono-tag inline-flex items-center gap-1"
                  style={{ color: 'var(--bg-dark-forest)' }}
                >
                  <Search size={11} aria-hidden="true" />
                  &quot;phase two&quot; pric*
                </span>
              }
            />
            <FeatureCard
              index={4}
              reducedMotion={Boolean(reducedMotion)}
              title="Hotkeys for everything"
              body="Start, pause, stop, hide the overlay or drop a bookmark without touching the mouse."
              chip={
                <span className="inline-flex items-center gap-1.5">
                  <Keyboard size={12} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
                  <Keycap combo="Ctrl+Alt+B" />
                </span>
              }
            />
            <FeatureCard
              index={5}
              reducedMotion={Boolean(reducedMotion)}
              title="Works with Wi-Fi off"
              body="Transcription runs locally on this laptop. 0 bytes sent."
              chip={
                <span
                  className="mono-tag inline-flex items-center gap-1 px-2.5 py-0.5 onrecord-pill"
                  style={{
                    backgroundColor: 'var(--accent-mint)',
                    color: 'var(--text-primary)'
                  }}
                >
                  <WifiOff size={11} aria-hidden="true" />
                  0 bytes sent
                </span>
              }
            />
          </section>

          {/* PRIVACY SECTION (DEEP PINE SPOTLIGHT) */}
          <motion.section
            id="privacy"
            initial={reducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.28, ease: EASE_CALM }}
            className="scroll-mt-24 onrecord-bento-forest p-6 sm:p-8"
          >
            <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-8 items-start">
              <div className="space-y-5">
                <div>
                  <span className="eyebrow-kicker" style={{ color: 'var(--text-on-dark-muted)' }}>
                    Privacy architecture
                  </span>
                  <h2
                    className="font-serif-editorial mt-1 text-3xl sm:text-4xl font-normal"
                    style={{ color: 'var(--text-on-dark)' }}
                  >
                    Built so you can <em>trust it</em>
                  </h2>
                </div>

                <ul className="space-y-3 text-sm" style={{ color: 'var(--text-on-dark)' }}>
                  {[
                    "A recording indicator you can't hide",
                    'A consent reminder at the start of every session',
                    `Everything stays in ${BRAND.dataFolder}`,
                    'A live counter of blocked network requests',
                    'Delete a session and get a receipt'
                  ].map((point) => (
                    <li key={point} className="flex items-center gap-2.5">
                      <CheckCircle2
                        size={15}
                        className="shrink-0"
                        style={{ color: 'var(--accent-mint)' }}
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>

                <div
                  className="inline-flex items-center gap-2.5 px-4 py-2 font-mono-tabular text-xs onrecord-pill"
                  style={{
                    backgroundColor: 'var(--bg-dark-charcoal)',
                    border: '1px solid var(--accent-mint-border)'
                  }}
                >
                  <Lock size={13} style={{ color: 'var(--accent-mint)' }} aria-hidden="true" />
                  <span style={{ color: 'var(--text-on-dark)' }}>
                    {state.recorder.blockedRequests} requests blocked
                  </span>
                  <span style={{ color: 'var(--text-on-dark-muted)' }}>·</span>
                  <span style={{ color: 'var(--accent-mint)' }}>0 bytes sent</span>
                </div>
              </div>

              <div
                className="rounded-3xl p-6 space-y-4"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text-primary)'
                }}
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle size={16} style={{ color: 'var(--state-paused)' }} aria-hidden="true" />
                  <h3 className="text-base font-semibold">
                    What we can&apos;t promise
                  </h3>
                </div>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  On some SSDs, old files may remain recoverable by forensic tools or Windows backups until overwritten. Laws on recording differ. Telling participants is your responsibility.
                </p>
                <Link
                  to="/privacy"
                  className="onrecord-btn onrecord-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold no-underline"
                >
                  <ShieldCheck size={13} aria-hidden="true" />
                  <span>Read the privacy note</span>
                </Link>
              </div>
            </div>
          </motion.section>

          {/* DEMO SECTION (OBSIDIAN SPOTLIGHT) */}
          <motion.section
            id="demo"
            initial={reducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.28, ease: EASE_CALM }}
            className="scroll-mt-24 space-y-5"
          >
            <div>
              <span className="eyebrow-kicker">Interactive walkthrough</span>
              <h2
                className="font-serif-editorial mt-1 text-3xl sm:text-4xl font-normal"
                style={{ color: 'var(--text-primary)' }}
              >
                Wi-Fi off. <em>Still transcribing.</em>
              </h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                One real call, recorded and transcribed with the network switched off.
              </p>
            </div>

            <div className="onrecord-bento-dark overflow-hidden">
              <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr]">
                <div className="flex flex-col justify-between p-6 sm:p-7">
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className="mono-tag inline-flex items-center gap-1.5 px-3 py-1 onrecord-pill"
                      style={{
                        backgroundColor: 'var(--accent-mint)',
                        color: 'var(--text-primary)'
                      }}
                    >
                      <WifiOff size={12} aria-hidden="true" />
                      <span>Wi-Fi off · 0 bytes sent</span>
                    </span>
                    <span className="mono-tag" style={{ color: 'var(--text-on-dark-muted)' }}>
                      {formatDemoTime(demoSecond)} / 03:00
                    </span>
                  </div>

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeChapter.sec}
                      initial={reducedMotion ? false : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: EASE_CALM }}
                      className="my-8 space-y-2.5"
                    >
                      <p className="mono-tag" style={{ color: 'var(--accent-coral)' }}>
                        {activeChapter.label}
                      </p>
                      <p
                        className="font-serif-editorial text-2xl leading-snug"
                        style={{ color: 'var(--text-on-dark)' }}
                      >
                        {activeChapter.detail}
                      </p>
                    </motion.div>
                  </AnimatePresence>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setDemoPlaying(!demoPlaying)}
                      className="onrecord-btn onrecord-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold"
                    >
                      {demoPlaying ? <Pause size={13} /> : <Play size={13} />}
                      <span>{demoPlaying ? 'Pause walkthrough' : 'Play 3-minute walkthrough'}</span>
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={180}
                      value={demoSecond}
                      onChange={(e) => setDemoSecond(Number(e.target.value))}
                      aria-label="Demo timeline"
                      className="flex-1 min-w-36 cursor-pointer accent-[var(--accent-mint)]"
                    />
                  </div>
                </div>

                <div
                  className="p-3 space-y-1.5"
                  style={{
                    borderTop: '1px solid var(--border-on-dark)',
                    backgroundColor: 'var(--bg-dark-forest)'
                  }}
                >
                  {DEMO_CHAPTERS.map((chap) => {
                    const active = activeChapter.sec === chap.sec
                    return (
                      <button
                        key={chap.sec}
                        type="button"
                        onClick={() => setDemoSecond(chap.sec)}
                        className="onrecord-btn flex w-full items-start gap-2.5 rounded-2xl p-3 text-left"
                        style={{
                          backgroundColor: active
                            ? 'var(--bg-dark-charcoal)'
                            : 'var(--bg-transparent)',
                          border: active
                            ? '1px solid var(--accent-mint-border)'
                            : '1px solid transparent'
                        }}
                      >
                        <Check
                          size={14}
                          className="mt-0.5 shrink-0"
                          style={{ color: active ? 'var(--accent-mint)' : 'var(--text-on-dark-muted)' }}
                          aria-hidden="true"
                        />
                        <div>
                          <p className="mono-tag" style={{ color: 'var(--text-on-dark)' }}>
                            {chap.label}
                          </p>
                          <p className="mt-1 text-xs" style={{ color: 'var(--text-on-dark-muted)' }}>
                            {chap.detail}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </motion.section>

          {/* FAQ */}
          <section className="space-y-5">
            <div>
              <span className="eyebrow-kicker">FAQ</span>
              <h2
                className="font-serif-editorial mt-1 text-3xl font-normal"
                style={{ color: 'var(--text-primary)' }}
              >
                Questions
              </h2>
            </div>
            <div className="space-y-2.5">
              {[
                {
                  q: 'Does it join my calls as a bot?',
                  a: 'No. It records audio on your laptop; nobody sees a bot.'
                },
                {
                  q: "Do I still need to tell people I'm recording?",
                  a: 'Yes. Laws differ by place, and telling people is your responsibility. VaartaNotes reminds you.'
                },
                {
                  q: 'Where is my data?',
                  a: `On this laptop, in ${BRAND.dataFolder}.`
                },
                {
                  q: 'Does it work without internet?',
                  a: 'Yes. Transcription runs on your laptop.'
                },
                {
                  q: 'Which model does it use?',
                  a: 'A local Whisper model, chosen by a 10-second speed check.'
                }
              ].map((item, idx) => (
                <motion.div
                  key={item.q}
                  initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.22, delay: idx * 0.04, ease: EASE_CALM }}
                  className="onrecord-row-pill px-5 py-4"
                >
                  <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {item.q}
                  </h3>
                  <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                    {item.a}
                  </p>
                </motion.div>
              ))}
            </div>
          </section>

          {/* FINAL CTA */}
          <motion.section
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.26, ease: EASE_CALM }}
            className="onrecord-bento-sage flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 p-8"
          >
            <div>
              <span className="eyebrow-kicker">Get started</span>
              <h2
                className="font-serif-editorial mt-1 text-3xl sm:text-4xl font-normal"
                style={{ color: 'var(--text-primary)' }}
              >
                Your next call, <em>written down.</em>
              </h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                {BRAND.subTagline}
              </p>
            </div>
            <div className="relative z-20 flex flex-wrap items-center gap-3">
              <DownloadMenuButton
                variant="primary"
                align="left"
                onSelectPlatform={(platform) => setDownloadNotice(platform)}
              />
              <Link
                to="/app"
                className="onrecord-btn onrecord-btn-dark inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium no-underline"
              >
                <span>Open live workspace</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <Link
                to="/gallery"
                className="onrecord-btn onrecord-btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium no-underline"
              >
                <span>Open UI Gallery</span>
                <ExternalLink size={13} aria-hidden="true" />
              </Link>
            </div>
          </motion.section>
        </div>
      </main>

      <LandingFooter />
    </div>
  )
}

const DiamondGlyph: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M8 1.2L14.8 8L8 14.8L1.2 8L8 1.2Z"
      style={{
        fill: 'var(--accent-coral)',
        stroke: 'var(--border-strong)'
      }}
      strokeWidth="1.2"
    />
  </svg>
)

const FeatureCard: React.FC<{
  index?: number
  reducedMotion?: boolean
  title: string
  body: string
  chip: React.ReactNode
}> = ({ index = 0, reducedMotion = false, title, body, chip }) => (
  <motion.div
    initial={reducedMotion ? false : { opacity: 0, y: 12 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, amount: 0.2 }}
    transition={{ duration: 0.24, delay: index * 0.04, ease: EASE_CALM }}
    whileHover={reducedMotion ? undefined : { y: -2 }}
    className="onrecord-bento-sage flex flex-col justify-between gap-4 p-5"
  >
    <div>
      <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
        {title}
      </h3>
      <p className="mt-1.5 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        {body}
      </p>
    </div>
    <div className="pt-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
      {chip}
    </div>
  </motion.div>
)

function formatDemoTime(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
