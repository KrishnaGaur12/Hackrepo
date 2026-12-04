import React, { useEffect, useState } from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertTriangle,
  Cpu,
  FolderOpen,
  Keyboard,
  Layers,
  Lock,
  Mic,
  RotateCcw,
  ShieldCheck,
  Trash2,
  type LucideIcon
} from 'lucide-react'
import type { AppSettings, AudioDevice, HotkeyMap, SettingsTab } from '@/bridge/schemas'
import { HOTKEY_LABELS } from '@/bridge/sampleData'
import { Keycap, Slider, Switch } from '@/components/ui/Primitives'

export interface SettingsProps {
  activeTab: SettingsTab
  onTabChange: (tab: SettingsTab) => void
  settings: AppSettings
  devices: AudioDevice[]
  blockedRequests: number
  bytesSent: number
  onSelectMicrophone: (id: string) => void
  onSelectSystemAudio: (id: string) => void
  onRunSetupCheck: () => void
  onUpdateHotkey: (key: keyof HotkeyMap, combo: string) => { conflictWith: string | null }
  onRevertHotkeys: () => void
  onResetHotkeys: () => void
  onUpdateSettings: (patch: Partial<AppSettings>) => void
  onToggleOfflineMode: () => void
  onOpenFolder: () => void
  onRequestDeleteAll: () => void
  showEncryptVariant?: boolean
  className?: string
}

const TAB_ITEMS: Array<{ id: SettingsTab; label: string; icon: LucideIcon }> = [
  { id: 'audio', label: 'Audio', icon: Mic },
  { id: 'hotkeys', label: 'Hotkeys', icon: Keyboard },
  { id: 'overlay', label: 'Overlay', icon: Layers },
  { id: 'ai-model', label: 'AI model', icon: Cpu },
  { id: 'privacy-storage', label: 'Privacy & storage', icon: ShieldCheck }
]

export const Settings: React.FC<SettingsProps> = ({
  activeTab,
  onTabChange,
  settings,
  devices,
  blockedRequests,
  bytesSent,
  onSelectMicrophone,
  onSelectSystemAudio,
  onRunSetupCheck,
  onUpdateHotkey,
  onRevertHotkeys,
  onResetHotkeys,
  onUpdateSettings,
  onToggleOfflineMode,
  onOpenFolder,
  onRequestDeleteAll,
  showEncryptVariant = false,
  className = ''
}) => {
  const reducedMotion = useReducedMotion()
  const [capturingKey, setCapturingKey] = useState<keyof HotkeyMap | null>(null)
  const [conflictInfo, setConflictInfo] = useState<{
    key: keyof HotkeyMap
    conflictWith: string
  } | null>(null)
  const [pulseZeroBytes, setPulseZeroBytes] = useState(false)

  const mics = devices.filter((d) => d.kind === 'microphone')
  const systems = devices.filter((d) => d.kind === 'system')

  useEffect(() => {
    setPulseZeroBytes(true)
    const t = window.setTimeout(() => setPulseZeroBytes(false), 380)
    return () => window.clearTimeout(t)
  }, [blockedRequests])

  useEffect(() => {
    if (!capturingKey) return
    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault()
      if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return
      if (e.key === 'Escape') {
        setCapturingKey(null)
        return
      }
      const mods: string[] = []
      if (e.ctrlKey) mods.push('Ctrl')
      if (e.altKey) mods.push('Alt')
      if (e.shiftKey) mods.push('Shift')
      const keyName = e.key.length === 1 ? e.key.toUpperCase() : e.key
      const combo = [...mods, keyName].join('+')
      const res = onUpdateHotkey(capturingKey, combo)
      if (res.conflictWith) {
        setConflictInfo({ key: capturingKey, conflictWith: res.conflictWith })
      } else {
        setConflictInfo(null)
      }
      setCapturingKey(null)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [capturingKey, onUpdateHotkey])

  const showEncrypt = showEncryptVariant || settings.privacy.encryptDataBuilt

  return (
    <div className={`onrecord-card-tactile overflow-hidden rounded-3xl ${className}`}>
      <Tabs.Root
        value={activeTab}
        onValueChange={(val) => onTabChange(val as SettingsTab)}
        className="flex flex-col"
      >
        <div
          className="px-6 pt-5 pb-4 space-y-3"
          style={{
            backgroundColor: 'var(--bg-app)',
            borderBottom: '1px solid var(--border-subtle)'
          }}
        >
          <div>
            <span className="eyebrow-kicker">Preferences &amp; guardrails</span>
            <h1
              className="font-serif-editorial text-3xl font-normal"
              style={{ color: 'var(--text-primary)' }}
            >
              Settings
            </h1>
          </div>

          <Tabs.List
            aria-label="Settings sections"
            className="inline-flex flex-wrap items-center gap-1 p-1 onrecord-pill"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            {TAB_ITEMS.map((tab) => {
              const Icon = tab.icon
              const selected = activeTab === tab.id
              return (
                <Tabs.Trigger
                  key={tab.id}
                  value={tab.id}
                  className="relative z-10 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium outline-none cursor-pointer onrecord-pill"
                  style={{
                    color: selected ? 'var(--text-primary)' : 'var(--text-secondary)'
                  }}
                >
                  {selected && (
                    <motion.span
                      layoutId="settings-tab-indicator"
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
                  <Icon size={13} />
                  <span>{tab.label}</span>
                </Tabs.Trigger>
              )
            })}
          </Tabs.List>
        </div>

        <div className="p-6" style={{ backgroundColor: 'var(--bg-app)' }}>
          {/* AUDIO TAB */}
          <Tabs.Content value="audio" className="space-y-3 outline-none">
            <SettingRow label="Microphone" htmlFor="setting-mic">
              <select
                id="setting-mic"
                value={settings.audio.microphoneId}
                onChange={(e) => onSelectMicrophone(e.target.value)}
                className="w-full max-w-xs px-3.5 py-2 text-xs font-medium outline-none onrecord-pill"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text-primary)'
                }}
              >
                {mics.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </SettingRow>

            <SettingRow label="System audio" htmlFor="setting-sys">
              <select
                id="setting-sys"
                value={settings.audio.systemAudioId}
                onChange={(e) => onSelectSystemAudio(e.target.value)}
                className="w-full max-w-xs px-3.5 py-2 text-xs font-medium outline-none onrecord-pill"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text-primary)'
                }}
              >
                {systems.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </SettingRow>

            <div className="pt-2">
              <button
                type="button"
                onClick={onRunSetupCheck}
                className="onrecord-btn onrecord-btn-primary px-4 py-2 text-xs font-semibold"
              >
                Run setup check
              </button>
            </div>
          </Tabs.Content>

          {/* HOTKEYS TAB */}
          <Tabs.Content value="hotkeys" className="space-y-3 outline-none">
            <div className="space-y-2">
              {HOTKEY_LABELS.map((row) => {
                const isCapturing = capturingKey === row.key
                const hasConflict = conflictInfo?.key === row.key
                return (
                  <div
                    key={row.key}
                    className={`onrecord-row-pill flex flex-wrap items-center justify-between gap-2 px-4 py-3 ${
                      hasConflict ? 'onrecord-conflict-shake' : ''
                    }`}
                    style={{
                      borderColor: hasConflict ? 'var(--accent-coral)' : 'var(--border-subtle)'
                    }}
                  >
                    <div>
                      <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {row.label}
                      </p>
                      {hasConflict && (
                        <p className="mt-0.5 text-xs font-medium" style={{ color: 'var(--state-rec-text)' }}>
                          Already used by {conflictInfo.conflictWith}.
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setConflictInfo(null)
                        setCapturingKey(isCapturing ? null : row.key)
                      }}
                      className="onrecord-btn"
                    >
                      <Keycap
                        combo={isCapturing ? 'Press keys…' : settings.hotkeys[row.key]}
                        active={isCapturing}
                      />
                    </button>
                  </div>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {settings.hotkeyRevertSeconds > 0 ? (
                <button
                  type="button"
                  onClick={onRevertHotkeys}
                  className="onrecord-btn onrecord-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
                >
                  <RotateCcw size={12} aria-hidden="true" />
                  <span>Revert ({settings.hotkeyRevertSeconds} s)</span>
                </button>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={onResetHotkeys}
                className="onrecord-btn onrecord-btn-secondary px-3.5 py-2 text-xs font-medium"
              >
                Reset to defaults
              </button>
            </div>
          </Tabs.Content>

          {/* OVERLAY TAB */}
          <Tabs.Content value="overlay" className="space-y-3 outline-none">
            <SettingRow label="Default size">
              <div
                className="inline-flex gap-1 p-1 onrecord-pill"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                {(['Small', 'Default', 'Large'] as const).map((sz) => {
                  const active = settings.overlay.defaultSize === sz
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          overlay: { ...settings.overlay, defaultSize: sz }
                        })
                      }
                      className="onrecord-btn px-3 py-1 text-xs font-medium"
                      style={{
                        backgroundColor: active ? 'var(--bg-elevated)' : 'var(--bg-transparent)',
                        border: `1px solid ${
                          active ? 'var(--border-strong)' : 'var(--bg-transparent)'
                        }`,
                        color: 'var(--text-primary)'
                      }}
                    >
                      {sz}
                    </button>
                  )
                })}
              </div>
            </SettingRow>

            <SettingRow label={`Opacity (${settings.overlay.opacity}%)`}>
              <div className="w-52">
                <Slider
                  value={settings.overlay.opacity}
                  min={40}
                  max={100}
                  onChange={(opacity) =>
                    onUpdateSettings({ overlay: { ...settings.overlay, opacity } })
                  }
                  ariaLabel="Opacity"
                />
              </div>
            </SettingRow>

            <SettingRow
              label={`Text size (${settings.overlay.textSize} px)`}
              description="Ctrl+0 resets to 14 px"
            >
              <div className="w-52">
                <Slider
                  value={settings.overlay.textSize}
                  min={10}
                  max={32}
                  onChange={(textSize) =>
                    onUpdateSettings({ overlay: { ...settings.overlay, textSize } })
                  }
                  ariaLabel="Text size"
                />
              </div>
            </SettingRow>

            <SettingRow label="High contrast">
              <Switch
                checked={settings.overlay.highContrast}
                onCheckedChange={(highContrast) =>
                  onUpdateSettings({ overlay: { ...settings.overlay, highContrast } })
                }
                ariaLabel="High contrast"
              />
            </SettingRow>

            <SettingRow
              label="Privacy mode"
              description="Hide the overlay from screen sharing and screenshots."
            >
              <Switch
                checked={settings.overlay.privacyMode}
                onCheckedChange={(privacyMode) =>
                  onUpdateSettings({ overlay: { ...settings.overlay, privacyMode } })
                }
                ariaLabel="Privacy mode"
              />
            </SettingRow>
          </Tabs.Content>

          {/* AI MODEL TAB */}
          <Tabs.Content value="ai-model" className="space-y-3 outline-none">
            <SettingRow label="Model" htmlFor="setting-model">
              <select
                id="setting-model"
                value={settings.aiModel.selection}
                onChange={(e) => {
                  const val = e.target.value as AppSettings['aiModel']['selection']
                  onUpdateSettings({
                    aiModel: {
                      ...settings.aiModel,
                      selection: val,
                      resolvedModel: val === 'Auto' ? 'base.en' : val,
                      modelMissing: false
                    }
                  })
                }}
                className="w-full max-w-xs px-3.5 py-2 text-xs font-medium outline-none onrecord-pill"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text-primary)'
                }}
              >
                <option value="Auto">Auto (base.en)</option>
                <option value="tiny.en">tiny.en</option>
                <option value="base.en">base.en</option>
                <option value="small.en">small.en</option>
              </select>
            </SettingRow>

            <SettingRow label="Language">
              <span className="mono-tag" style={{ color: 'var(--text-primary)' }}>
                {settings.aiModel.language}
              </span>
            </SettingRow>

            {settings.aiModel.modelMissing && (
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-2xl px-4 py-3 text-xs"
                style={{
                  backgroundColor: 'var(--accent-amber-bg)',
                  border: '1px solid var(--accent-amber-border)',
                  color: 'var(--text-primary)'
                }}
              >
                <span className="flex items-center gap-2 font-medium">
                  <AlertTriangle size={14} style={{ color: 'var(--state-paused)' }} aria-hidden="true" />
                  <span>Model file is missing. Reinstall it locally to resume transcription.</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      aiModel: { ...settings.aiModel, modelMissing: false }
                    })
                  }
                  className="onrecord-btn onrecord-btn-primary px-3.5 py-1.5 text-xs font-semibold shrink-0"
                >
                  Reinstall model
                </button>
              </div>
            )}

            <div className="onrecord-bento-sage flex items-center justify-between px-4 py-3 text-xs">
              <span style={{ color: 'var(--text-secondary)' }}>
                Last speed check: {settings.aiModel.lastSpeedCheck}
              </span>
              <span className="mono-tag" style={{ color: 'var(--bg-dark-forest)' }}>
                Verified local
              </span>
            </div>
          </Tabs.Content>

          {/* PRIVACY & STORAGE TAB */}
          <Tabs.Content value="privacy-storage" className="space-y-3 outline-none">
            <SettingRow label="Offline mode">
              <Switch
                checked={settings.privacy.offlineMode}
                onCheckedChange={onToggleOfflineMode}
                ariaLabel="Offline mode"
              />
            </SettingRow>

            {/* Dark Spotlight Live Proof Card */}
            <div className="onrecord-bento-forest flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="flex items-center gap-2.5 text-xs font-medium font-mono-tabular">
                <Lock size={14} style={{ color: 'var(--accent-mint)' }} aria-hidden="true" />
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={blockedRequests}
                    initial={reducedMotion ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
                    transition={{ duration: reducedMotion ? 0 : 0.2 }}
                    style={{ color: 'var(--text-on-dark)' }}
                  >
                    {blockedRequests} requests blocked
                  </motion.span>
                </AnimatePresence>
                <span style={{ color: 'var(--text-on-dark-muted)' }}>·</span>
                <span
                  className="mono-tag px-2.5 py-1 onrecord-pill"
                  style={{
                    backgroundColor: pulseZeroBytes ? 'var(--accent-mint)' : 'var(--accent-mint-bg)',
                    color: pulseZeroBytes ? 'var(--text-primary)' : 'var(--accent-mint)',
                    border: '1px solid var(--accent-mint-border)',
                    transition: reducedMotion ? 'none' : 'all 280ms var(--ease-standard)'
                  }}
                >
                  {bytesSent} bytes sent
                </span>
              </div>
              <span className="mono-tag" style={{ color: 'var(--text-on-dark-muted)' }}>
                Live counter
              </span>
            </div>

            <SettingRow label="Remind me about consent at the start">
              <Switch
                checked={settings.privacy.remindConsent}
                onCheckedChange={(remindConsent) =>
                  onUpdateSettings({ privacy: { ...settings.privacy, remindConsent } })
                }
                ariaLabel="Remind me about consent at the start"
              />
            </SettingRow>

            <SettingRow label="Keep audio files">
              <Switch
                checked={settings.privacy.keepAudioFiles}
                onCheckedChange={(keepAudioFiles) =>
                  onUpdateSettings({ privacy: { ...settings.privacy, keepAudioFiles } })
                }
                ariaLabel="Keep audio files"
              />
            </SettingRow>

            <SettingRow
              label="Auto-delete after"
              description={`Last cleanup: ${settings.privacy.lastCleanup}`}
              htmlFor="setting-autodelete"
            >
              <select
                id="setting-autodelete"
                value={settings.privacy.autoDeleteAfter}
                onChange={(e) =>
                  onUpdateSettings({
                    privacy: {
                      ...settings.privacy,
                      autoDeleteAfter: e.target.value as AppSettings['privacy']['autoDeleteAfter']
                    }
                  })
                }
                className="px-3.5 py-1.5 text-xs font-medium outline-none onrecord-pill"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text-primary)'
                }}
              >
                <option value="Never">Never</option>
                <option value="7">7 days</option>
                <option value="30">30 days</option>
                <option value="90">90 days</option>
              </select>
            </SettingRow>

            {showEncrypt && (
              <div className="onrecord-row-pill space-y-2 px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Encrypt my data
                    </p>
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      Protected by Windows. Takes a minute for existing sessions.
                    </p>
                  </div>
                  <Switch
                    checked={settings.privacy.encryptDataEnabled}
                    onCheckedChange={(encryptDataEnabled) =>
                      onUpdateSettings({
                        privacy: { ...settings.privacy, encryptDataEnabled }
                      })
                    }
                    ariaLabel="Encrypt my data"
                  />
                </div>
                {settings.privacy.encryptDataEnabled && (
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${settings.privacy.encryptProgress}%`,
                        backgroundColor: 'var(--bg-dark-forest)'
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            <SettingRow label={`Data folder: ${settings.privacy.dataFolder}`}>
              <button
                type="button"
                onClick={onOpenFolder}
                className="onrecord-btn onrecord-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium"
              >
                <FolderOpen size={13} aria-hidden="true" />
                <span>Open folder</span>
              </button>
            </SettingRow>

            <div className="pt-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
              <button
                type="button"
                onClick={onRequestDeleteAll}
                className="onrecord-btn onrecord-btn-danger-solid inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold"
              >
                <Trash2 size={13} aria-hidden="true" />
                <span>Delete all data</span>
              </button>
            </div>
          </Tabs.Content>
        </div>
      </Tabs.Root>
    </div>
  )
}

const SettingRow: React.FC<{
  label: string
  description?: string
  htmlFor?: string
  children: React.ReactNode
}> = ({ label, description, htmlFor, children }) => (
  <div className="onrecord-row-pill flex flex-wrap items-center justify-between gap-3 px-4 py-3">
    <div className="min-w-0">
      <label
        htmlFor={htmlFor}
        className="block text-xs font-semibold"
        style={{ color: 'var(--text-primary)' }}
      >
        {label}
      </label>
      {description && (
        <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
          {description}
        </p>
      )}
    </div>
    {children}
  </div>
)
