import React, { useState } from 'react'
import {
  Check,
  ChevronRight,
  Eye,
  FolderOpen,
  Headphones,
  Mic,
  Pause,
  Play,
  Power,
  Settings,
  Shield,
  ShieldCheck,
  Square
} from 'lucide-react'
import type { AudioDevice, HotkeyMap, RecorderStatus } from '@/bridge/schemas'
import { formatDuration } from '@/bridge/mockBridge'
import { OnRecordLogo } from '@/components/ui/Logo'

export interface TrayIconButtonProps {
  status: RecorderStatus
  elapsedSeconds: number
  offlineMode: boolean
  onLeftClick: () => void
  onRightClick: () => void
}

export function getTrayTooltip(
  status: RecorderStatus,
  elapsedSeconds: number,
  offlineMode: boolean
): string {
  if (status === 'recording') {
    return `Recording ${formatDuration(elapsedSeconds)}${offlineMode ? ' · Offline' : ''}`
  }
  if (status === 'paused') {
    return `Paused ${formatDuration(elapsedSeconds)}`
  }
  return 'VaartaNotes: idle (Ctrl+Alt+R to record)'
}

export const TrayIconButton: React.FC<TrayIconButtonProps> = ({
  status,
  elapsedSeconds,
  offlineMode,
  onLeftClick,
  onRightClick
}) => {
  const tooltip = getTrayTooltip(status, elapsedSeconds, offlineMode)

  return (
    <button
      type="button"
      title={tooltip}
      aria-label={tooltip}
      onClick={onLeftClick}
      onContextMenu={(e) => {
        e.preventDefault()
        onRightClick()
      }}
      className="onrecord-btn onrecord-btn-secondary flex items-center gap-2 px-3 py-1.5"
    >
      <OnRecordLogo size={20} showRecordingDot status={status} />
      <span className="hidden sm:inline text-xs font-medium whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
        {tooltip}
      </span>
    </button>
  )
}

export interface TrayMenuProps {
  status: RecorderStatus
  overlayVisible: boolean
  offlineMode: boolean
  hotkeys: HotkeyMap
  devices: AudioDevice[]
  selectedMicId: string
  selectedSystemId: string
  onStartStop: () => void
  onPauseResume: () => void
  onStopAndSave: () => void
  onToggleOverlay: () => void
  onOpenLibrary: () => void
  onToggleOfflineMode: () => void
  onSelectMicrophone: (id: string) => void
  onSelectSystemAudio: (id: string) => void
  onOpenPrivacyConsent: () => void
  onOpenSettings: () => void
  onQuit: () => void
  defaultOpenSubmenu?: 'none' | 'mic' | 'system'
}

export const TrayMenu: React.FC<TrayMenuProps> = ({
  status,
  overlayVisible,
  offlineMode,
  hotkeys,
  devices,
  selectedMicId,
  selectedSystemId,
  onStartStop,
  onPauseResume,
  onStopAndSave,
  onToggleOverlay,
  onOpenLibrary,
  onToggleOfflineMode,
  onSelectMicrophone,
  onSelectSystemAudio,
  onOpenPrivacyConsent,
  onOpenSettings,
  onQuit,
  defaultOpenSubmenu = 'none'
}) => {
  const [openSubmenu, setOpenSubmenu] = useState<'none' | 'mic' | 'system'>(defaultOpenSubmenu)
  const isRecordingOrPaused = status === 'recording' || status === 'paused'
  const isPaused = status === 'paused'

  const mics = devices.filter((d) => d.kind === 'microphone')
  const systems = devices.filter((d) => d.kind === 'system')

  return (
    <div
      role="menu"
      aria-label="VaartaNotes system tray menu"
      className="relative w-72 rounded-2xl p-2 text-xs select-none"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        border: '1.5px solid var(--border-strong)',
        boxShadow: 'var(--shadow-toast)',
        color: 'var(--text-primary)'
      }}
    >
      <MenuItem
        icon={
          isRecordingOrPaused ? (
            <Square size={13} style={{ color: 'var(--state-rec-text)' }} />
          ) : (
            <Play size={13} style={{ color: 'var(--bg-dark-forest)' }} />
          )
        }
        label={isRecordingOrPaused ? 'Stop recording' : 'Start recording'}
        shortcut={hotkeys.startStop}
        onClick={onStartStop}
      />

      <MenuItem
        icon={isPaused ? <Play size={13} /> : <Pause size={13} />}
        label={isPaused ? 'Resume' : 'Pause'}
        shortcut={hotkeys.pauseResume}
        disabled={!isRecordingOrPaused}
        onClick={onPauseResume}
      />

      <MenuItem
        icon={<Square size={13} fill="currentColor" style={{ color: 'var(--accent-coral)' }} />}
        label="Stop and save"
        shortcut={hotkeys.stopSave}
        disabled={!isRecordingOrPaused}
        onClick={onStopAndSave}
      />

      <MenuDivider />

      <MenuItem
        icon={<Eye size={13} />}
        label={overlayVisible ? 'Hide live transcript' : 'Show live transcript'}
        shortcut={hotkeys.toggleOverlay}
        onClick={onToggleOverlay}
      />

      <MenuItem
        icon={<FolderOpen size={13} />}
        label="Open library"
        shortcut={hotkeys.openLibrary}
        onClick={onOpenLibrary}
      />

      <MenuDivider />

      <MenuItem
        icon={
          <ShieldCheck
            size={13}
            style={{ color: offlineMode ? 'var(--bg-dark-forest)' : 'var(--text-muted)' }}
          />
        }
        label="Offline mode"
        checked={offlineMode}
        onClick={onToggleOfflineMode}
      />

      {/* Microphone submenu */}
      <div className="relative">
        <button
          type="button"
          role="menuitem"
          aria-expanded={openSubmenu === 'mic'}
          onClick={() => setOpenSubmenu(openSubmenu === 'mic' ? 'none' : 'mic')}
          className="onrecord-btn onrecord-btn-ghost flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left"
          style={{ color: 'var(--text-primary)' }}
        >
          <span className="flex items-center gap-2">
            <Mic size={13} style={{ color: 'var(--bg-dark-forest)' }} aria-hidden="true" />
            <span>Microphone</span>
          </span>
          <ChevronRight size={13} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
        </button>

        {openSubmenu === 'mic' && (
          <div
            role="menu"
            aria-label="Microphone devices"
            className="mt-1 ml-3 space-y-0.5 rounded-xl p-1"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            {mics.map((d) => (
              <MenuItem
                key={d.id}
                label={d.label}
                checked={d.id === selectedMicId}
                onClick={() => {
                  onSelectMicrophone(d.id)
                  setOpenSubmenu('none')
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* System audio submenu */}
      <div className="relative">
        <button
          type="button"
          role="menuitem"
          aria-expanded={openSubmenu === 'system'}
          onClick={() => setOpenSubmenu(openSubmenu === 'system' ? 'none' : 'system')}
          className="onrecord-btn onrecord-btn-ghost flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left"
          style={{ color: 'var(--text-primary)' }}
        >
          <span className="flex items-center gap-2">
            <Headphones size={13} style={{ color: 'var(--state-rec-text)' }} aria-hidden="true" />
            <span>System audio</span>
          </span>
          <ChevronRight size={13} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
        </button>

        {openSubmenu === 'system' && (
          <div
            role="menu"
            aria-label="System audio devices"
            className="mt-1 ml-3 space-y-0.5 rounded-xl p-1"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            {systems.map((d) => (
              <MenuItem
                key={d.id}
                label={d.label}
                checked={d.id === selectedSystemId}
                onClick={() => {
                  onSelectSystemAudio(d.id)
                  setOpenSubmenu('none')
                }}
              />
            ))}
          </div>
        )}
      </div>

      <MenuDivider />

      <MenuItem
        icon={<Shield size={13} />}
        label="Privacy & consent…"
        onClick={onOpenPrivacyConsent}
      />

      <MenuItem
        icon={<Settings size={13} />}
        label="Settings…"
        onClick={onOpenSettings}
      />

      <MenuDivider />

      <MenuItem
        icon={<Power size={13} style={{ color: 'var(--state-rec-text)' }} />}
        label="Quit VaartaNotes"
        onClick={onQuit}
      />
    </div>
  )
}

const MenuDivider: React.FC = () => (
  <div className="my-1.5 h-px w-full" style={{ backgroundColor: 'var(--border-subtle)' }} />
)

const MenuItem: React.FC<{
  icon?: React.ReactNode
  label: string
  shortcut?: string
  checked?: boolean
  disabled?: boolean
  onClick: () => void
}> = ({ icon, label, shortcut, checked, disabled, onClick }) => (
  <button
    type="button"
    role="menuitem"
    disabled={disabled}
    onClick={onClick}
    className="onrecord-btn onrecord-btn-ghost flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left disabled:opacity-40"
    style={{ color: 'var(--text-primary)' }}
  >
    <span className="flex items-center gap-2 min-w-0">
      <span className="flex h-4 w-4 shrink-0 items-center justify-center">
        {checked ? (
          <Check size={13} style={{ color: 'var(--bg-dark-forest)' }} aria-hidden="true" />
        ) : (
          icon
        )}
      </span>
      <span className="truncate font-medium">{label}</span>
    </span>
    {shortcut && (
      <span className="font-mono-tabular text-xs shrink-0" style={{ color: 'var(--text-muted)' }}>
        {shortcut}
      </span>
    )}
  </button>
)
