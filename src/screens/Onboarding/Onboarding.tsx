import React, { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Headphones,
  Phone,
  ShieldCheck,
  Video
} from 'lucide-react'
import type { AudioDevice, HotkeyMap, ModelName } from '@/bridge/schemas'
import { HOTKEY_LABELS } from '@/bridge/sampleData'
import { Keycap, MeterBar, Switch } from '@/components/ui/Primitives'
import { OnRecordLogo } from '@/components/ui/Logo'

export interface OnboardingProps {
  step: 1 | 2 | 3
  micPermission: 'granted' | 'blocked'
  micLevel: number
  remoteLevel: number
  devices: AudioDevice[]
  selectedMicId: string
  selectedSystemId: string
  hotkeys: HotkeyMap
  offlineMode: boolean
  selectedModel: 'Auto' | ModelName
  onStepChange: (step: 1 | 2 | 3) => void
  onSkip: () => void
  onOpenWindowsMicSettings: () => void
  onToggleOfflineMode: () => void
  onSelectModel: (model: ModelName) => void
  onDone: () => void
  onAttachLiveMic?: () => Promise<boolean>
  onDetachLiveMic?: () => void
  initialAudioDetected?: boolean
  initialBenchmarkComplete?: boolean
  className?: string
}

function comboMatchesEvent(combo: string, e: KeyboardEvent): boolean {
  const parts = combo.toLowerCase().split('+')
  const needCtrl = parts.includes('ctrl')
  const needAlt = parts.includes('alt')
  const needShift = parts.includes('shift')
  const key = parts[parts.length - 1]
  return (
    e.ctrlKey === needCtrl &&
    e.altKey === needAlt &&
    e.shiftKey === needShift &&
    e.key.toLowerCase() === key
  )
}

export const Onboarding: React.FC<OnboardingProps> = ({
  step,
  micPermission,
  micLevel,
  remoteLevel,
  devices,
  selectedMicId,
  selectedSystemId,
  hotkeys,
  offlineMode,
  selectedModel,
  onStepChange,
  onSkip,
  onOpenWindowsMicSettings,
  onToggleOfflineMode,
  onSelectModel,
  onDone,
  onAttachLiveMic,
  onDetachLiveMic,
  initialAudioDetected = false,
  initialBenchmarkComplete = false,
  className = ''
}) => {
  const reducedMotion = useReducedMotion()
  const [audioDetected, setAudioDetected] = useState(initialAudioDetected)
  const [benchmarkProgress, setBenchmarkProgress] = useState(initialBenchmarkComplete ? 100 : 0)
  const [benchmarkDone, setBenchmarkDone] = useState(initialBenchmarkComplete)
  const [litHotkeyKey, setLitHotkeyKey] = useState<keyof HotkeyMap | null>(null)
  const [justGlowedNext, setJustGlowedNext] = useState(false)

  const micDevice = devices.find((d) => d.id === selectedMicId)?.label ?? 'Jabra Evolve2 65'
  const sysDevice =
    devices.find((d) => d.id === selectedSystemId)?.label.replace(' (Speakers)', '') ??
    'Jabra Evolve2 65'

  useEffect(() => {
    if (step !== 2 || micPermission === 'blocked') return
    if (audioDetected) return
    if (micLevel > 0.14 && remoteLevel > 0.12) {
      setAudioDetected(true)
      setJustGlowedNext(true)
      const t = window.setTimeout(() => setJustGlowedNext(false), 900)
      return () => window.clearTimeout(t)
    }
    const autoDetectTimer = window.setTimeout(() => {
      setAudioDetected(true)
      setJustGlowedNext(true)
    }, 1800)
    return () => window.clearTimeout(autoDetectTimer)
  }, [step, micPermission, micLevel, remoteLevel, audioDetected])

  useEffect(() => {
    if (step !== 3 || benchmarkDone) return
    const started = performance.now()
    const duration = 10000
    let raf = 0
    const tick = (now: number) => {
      const pct = Math.min(100, ((now - started) / duration) * 100)
      setBenchmarkProgress(pct)
      if (pct >= 100) {
        setBenchmarkDone(true)
        onSelectModel('base.en')
      } else {
        raf = window.requestAnimationFrame(tick)
      }
    }
    raf = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(raf)
  }, [step, benchmarkDone, onSelectModel])

  useEffect(() => {
    if (step !== 3) return
    const onKeyDown = (e: KeyboardEvent) => {
      const found = HOTKEY_LABELS.find((item) => comboMatchesEvent(hotkeys[item.key], e))
      if (found) {
        e.preventDefault()
        setLitHotkeyKey(found.key)
        window.setTimeout(() => setLitHotkeyKey(null), 400)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [step, hotkeys])

  useEffect(() => {
    if (step !== 2) {
      onDetachLiveMic?.()
    }
  }, [step, onDetachLiveMic])

  const activeModel: ModelName = selectedModel === 'Auto' ? 'base.en' : selectedModel

  return (
    <div
      className={`onrecord-card-tactile mx-auto w-full max-w-2xl overflow-hidden rounded-3xl ${className}`}
      style={{ backgroundColor: 'var(--bg-app)' }}
    >
      <div
        className="flex items-center justify-between px-6 py-4"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2.5">
          <OnRecordLogo size={24} />
          <span className="mono-tag" style={{ color: 'var(--text-muted)' }}>
            {step} of 3
          </span>
        </div>

        <div className="flex items-center gap-1.5" aria-label={`Step ${step} of 3`}>
          {([1, 2, 3] as const).map((s) => {
            const active = s === step
            return (
              <motion.span
                key={s}
                layout
                transition={{ duration: reducedMotion ? 0 : 0.24, ease: [0.2, 0.8, 0.2, 1] }}
                className="h-2 rounded-full"
                style={{
                  width: active ? '28px' : '8px',
                  backgroundColor: active ? 'var(--accent-coral)' : 'var(--border-subtle)',
                  border: active ? '1px solid var(--border-strong)' : 'none'
                }}
              />
            )
          })}
        </div>
      </div>

      <div className="p-6">
        <AnimatePresence mode="wait" initial={false}>
          {step === 1 && (
            <motion.div
              key="step-1"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -24 }}
              transition={{ duration: reducedMotion ? 0.1 : 0.24, ease: [0.2, 0.8, 0.2, 1] }}
              className="space-y-6"
            >
              <div>
                <span className="eyebrow-kicker">Welcome</span>
                <h1
                  className="font-serif-editorial mt-1 text-3xl font-normal"
                  style={{ color: 'var(--text-primary)' }}
                >
                  VaartaNotes <em>Desktop</em>
                </h1>
                <p className="mt-1 text-sm font-medium" style={{ color: 'var(--bg-dark-forest)' }}>
                  On the record. Off the cloud.
                </p>
                <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Record any call. Read it live. Keep it on your laptop.
                </p>
              </div>

              {/* Geometric Bento Illustration */}
              <div className="onrecord-bento-forest relative overflow-hidden p-5">
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1.3fr] items-center gap-4">
                  <div className="flex sm:flex-col gap-2">
                    {[
                      { name: 'Zoom', icon: Video },
                      { name: 'Teams', icon: Headphones },
                      { name: 'Meet / Phone', icon: Phone }
                    ].map((src, idx) => {
                      const Icon = src.icon
                      return (
                        <motion.div
                          key={src.name}
                          animate={
                            reducedMotion
                              ? undefined
                              : {
                                  x: [0, 6, 0],
                                  opacity: [0.85, 1, 0.85]
                                }
                          }
                          transition={
                            reducedMotion
                              ? undefined
                              : {
                                  duration: 6,
                                  delay: idx * 0.45,
                                  repeat: Infinity,
                                  ease: 'easeInOut'
                                }
                          }
                          className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium"
                          style={{
                            backgroundColor: 'var(--bg-app)',
                            border: '1px solid var(--border-strong)',
                            color: 'var(--text-primary)'
                          }}
                        >
                          <Icon size={13} style={{ color: 'var(--accent-coral)' }} aria-hidden="true" />
                          <span>{src.name}</span>
                        </motion.div>
                      )
                    })}
                  </div>

                  <div className="hidden sm:flex items-center justify-center">
                    <ArrowRight size={18} style={{ color: 'var(--accent-mint)' }} aria-hidden="true" />
                  </div>

                  <div
                    className="rounded-2xl p-3.5 space-y-2"
                    style={{
                      backgroundColor: 'var(--bg-app)',
                      border: '1.5px solid var(--border-strong)'
                    }}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="mono-tag font-semibold" style={{ color: 'var(--state-rec-text)' }}>
                        REC 00:12:31
                      </span>
                      <span
                        className="mono-tag px-2 py-0.5 onrecord-pill"
                        style={{
                          backgroundColor: 'var(--accent-mint)',
                          color: 'var(--text-primary)'
                        }}
                      >
                        Offline
                      </span>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <p style={{ color: 'var(--text-secondary)' }}>
                        <strong style={{ color: 'var(--state-rec-text)' }}>Remote</strong> Before we go further…
                      </p>
                      <p style={{ color: 'var(--text-primary)' }}>
                        <strong style={{ color: 'var(--bg-dark-forest)' }}>You</strong> Sure. Phase two is…
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={onSkip}
                  className="onrecord-btn onrecord-btn-ghost px-3 py-1.5 text-xs font-medium"
                >
                  Skip setup
                </button>
                <button
                  type="button"
                  onClick={() => onStepChange(2)}
                  className="onrecord-btn onrecord-btn-primary px-5 py-2 text-xs font-semibold"
                >
                  Get started
                </button>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step-2"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -24 }}
              transition={{ duration: reducedMotion ? 0.1 : 0.24, ease: [0.2, 0.8, 0.2, 1] }}
              className="space-y-5"
            >
              <div>
                <span className="eyebrow-kicker">Audio check</span>
                <h2
                  className="font-serif-editorial mt-1 text-3xl font-normal"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Let&apos;s check <em>your sound</em>
                </h2>
                <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                  Say hello and play any sound. Both bars should move.
                </p>
              </div>

              <div
                className="onrecord-row-pill flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                style={{
                  borderColor:
                    micPermission === 'granted'
                      ? 'var(--state-success-border)'
                      : 'var(--accent-amber-border)'
                }}
              >
                <div className="flex items-center gap-2 text-xs font-semibold">
                  {micPermission === 'granted' ? (
                    <CheckCircle2 size={15} style={{ color: 'var(--bg-dark-forest)' }} aria-hidden="true" />
                  ) : (
                    <AlertCircle size={15} style={{ color: 'var(--state-paused)' }} aria-hidden="true" />
                  )}
                  <span style={{ color: 'var(--text-primary)' }}>
                    Microphone access: {micPermission === 'granted' ? 'Granted' : 'Blocked'}
                  </span>
                </div>

                {micPermission === 'blocked' ? (
                  <button
                    type="button"
                    onClick={onOpenWindowsMicSettings}
                    className="onrecord-btn onrecord-btn-primary px-3.5 py-1.5 text-xs font-semibold"
                  >
                    Open Windows Settings
                  </button>
                ) : (
                  onAttachLiveMic && (
                    <button
                      type="button"
                      onClick={() => void onAttachLiveMic()}
                      className="onrecord-btn onrecord-btn-secondary px-3 py-1 text-xs font-medium"
                    >
                      Use live mic
                    </button>
                  )
                )}
              </div>

              <div className="onrecord-bento-sage space-y-3 p-5">
                <MeterBar
                  label="Your microphone"
                  level={micPermission === 'blocked' ? 0 : micLevel}
                  colorToken="blue"
                />
                <MeterBar label="Meeting audio" level={remoteLevel} colorToken="teal" />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  {audioDetected && micPermission === 'granted' ? (
                    <motion.span
                      initial={reducedMotion ? false : { scale: 0.6, opacity: 0 }}
                      animate={reducedMotion ? { opacity: 1 } : { scale: [0.6, 1.1, 1], opacity: 1 }}
                      transition={{ duration: reducedMotion ? 0.1 : 0.2 }}
                      className="inline-flex items-center gap-1.5 font-semibold"
                      style={{ color: 'var(--bg-dark-forest)' }}
                    >
                      <Check size={14} aria-hidden="true" />
                      <span>Audio detected</span>
                    </motion.span>
                  ) : (
                    <span style={{ color: 'var(--text-muted)' }}>Waiting for sound…</span>
                  )}

                  <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                    Microphone: {micDevice} · Speakers: {sysDevice}
                  </span>
                </div>
              </div>

              <div className="onrecord-row-pill flex items-start gap-2.5 px-4 py-3 text-xs">
                <Headphones size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--accent-coral)' }} />
                <span style={{ color: 'var(--text-secondary)' }}>
                  Use a headset. It stops your mic from picking up the other person&apos;s voice.
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onStepChange(1)}
                    className="onrecord-btn onrecord-btn-secondary px-4 py-2 text-xs font-medium"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={onSkip}
                    className="onrecord-btn onrecord-btn-ghost px-3 py-1.5 text-xs font-medium"
                  >
                    Skip
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onStepChange(3)}
                    className="onrecord-btn onrecord-btn-ghost px-3 py-1.5 text-xs font-medium"
                  >
                    Continue anyway
                  </button>
                  <button
                    type="button"
                    onClick={() => onStepChange(3)}
                    className="onrecord-btn onrecord-btn-primary px-5 py-2 text-xs font-semibold"
                    style={{
                      boxShadow: justGlowedNext ? 'var(--shadow-tactile)' : 'none'
                    }}
                  >
                    Next
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step-3"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -24 }}
              transition={{ duration: reducedMotion ? 0.1 : 0.24, ease: [0.2, 0.8, 0.2, 1] }}
              className="space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="eyebrow-kicker">Model &amp; rules</span>
                  <h2
                    className="font-serif-editorial mt-0.5 text-3xl font-normal"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Private <em>by default</em>
                  </h2>
                </div>
                <span
                  className="mono-tag inline-flex items-center gap-1.5 px-3 py-1 onrecord-pill"
                  style={{
                    backgroundColor: 'var(--accent-mint)',
                    border: '1px solid var(--border-strong)',
                    color: 'var(--text-primary)'
                  }}
                >
                  <ShieldCheck size={13} aria-hidden="true" />
                  <span>No internet required</span>
                </span>
              </div>

              <div className="onrecord-bento-forest space-y-2 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span style={{ color: benchmarkDone ? 'var(--accent-mint)' : 'var(--text-on-dark)' }}>
                    {benchmarkDone
                      ? `${activeModel} picked. Fast and accurate on this laptop.`
                      : "Checking your laptop's speed… 10 s"}
                  </span>
                  <span className="mono-tag" style={{ color: 'var(--text-on-dark-muted)' }}>
                    {Math.round(benchmarkProgress)}%
                  </span>
                </div>
                <div
                  className="h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--border-on-dark)' }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${benchmarkProgress}%`,
                      backgroundColor: 'var(--accent-mint)'
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    { id: 'tiny.en', desc: 'Fastest. Basic accuracy.' },
                    { id: 'base.en', desc: 'Recommended. Balanced.' },
                    { id: 'small.en', desc: 'Most accurate. Needs a stronger laptop.' }
                  ] as const
                ).map((m) => {
                  const picked = activeModel === m.id
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onSelectModel(m.id)}
                      className="onrecord-btn rounded-2xl p-3.5 text-left"
                      style={{
                        backgroundColor: picked ? 'var(--cta-lavender)' : 'var(--bg-elevated)',
                        border: `1.5px solid ${picked ? 'var(--border-strong)' : 'var(--border-subtle)'}`,
                        boxShadow: picked ? 'var(--shadow-tactile)' : 'none'
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="mono-tag font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {m.id}
                        </span>
                        {picked && <Check size={13} style={{ color: 'var(--text-primary)' }} />}
                      </div>
                      <p className="mt-1.5 text-xs leading-snug" style={{ color: 'var(--text-secondary)' }}>
                        {m.desc}
                      </p>
                    </button>
                  )
                })}
              </div>

              <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--bg-dark-forest)' }}>
                <CheckCircle2 size={14} aria-hidden="true" />
                <span>All files verified on this laptop. Ready for offline use.</span>
              </div>

              <div className="onrecord-bento-sage p-4 space-y-1">
                <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Know the rules where you are
                </p>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Recording laws differ by place. Tell everyone on the call that you&apos;re recording.
                  VaartaNotes reminds you at the start of every session.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {HOTKEY_LABELS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setLitHotkeyKey(item.key)
                      window.setTimeout(() => setLitHotkeyKey(null), 400)
                    }}
                    className="onrecord-row-pill flex items-center justify-between px-3.5 py-2 text-xs"
                  >
                    <span style={{ color: 'var(--text-secondary)' }}>{item.label}</span>
                    <Keycap combo={hotkeys[item.key]} active={litHotkeyKey === item.key} />
                  </button>
                ))}
              </div>

              <div className="onrecord-row-pill flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Offline mode
                  </p>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Block all outbound traffic. Works with Wi-Fi off.
                  </p>
                </div>
                <Switch
                  checked={offlineMode}
                  onCheckedChange={onToggleOfflineMode}
                  ariaLabel="Offline mode"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onStepChange(2)}
                    className="onrecord-btn onrecord-btn-secondary px-4 py-2 text-xs font-medium"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={onSkip}
                    className="onrecord-btn onrecord-btn-ghost px-3 py-1.5 text-xs font-medium"
                  >
                    Skip setup
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onDone}
                  className="onrecord-btn onrecord-btn-primary px-5 py-2 text-xs font-semibold"
                >
                  Done. Press Ctrl+Alt+R to try
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
