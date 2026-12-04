import React from 'react'
import { ArrowRight } from 'lucide-react'

interface ClickRow {
  control: string
  outcome: string
  targetSection?: string
}

const CLICK_MAP_GROUPS: Array<{ surface: string; rows: ClickRow[] }> = [
  {
    surface: 'Tray',
    rows: [
      { control: 'Tray icon left-click', outcome: 'Toggle overlay show/hide', targetSection: '#gallery-overlay' },
      { control: 'Start / Stop recording', outcome: 'Start session / 3 s "press again" toast', targetSection: '#gallery-toasts' },
      { control: 'Pause / Resume', outcome: 'Toggle pause (amber header + paused meters)', targetSection: '#gallery-overlay' },
      { control: 'Stop and save', outcome: 'End session, show "Recording stopped" toast', targetSection: '#gallery-toasts' },
      { control: 'Show / hide live transcript', outcome: 'Toggle overlay', targetSection: '#gallery-overlay' },
      { control: 'Open library', outcome: 'Library window', targetSection: '#gallery-library' },
      { control: 'Offline mode (checkmark)', outcome: 'Toggles offline mode; toast "Offline mode on"', targetSection: '#gallery-tray' },
      { control: 'Microphone / System audio submenus', outcome: 'Device list, switches device, toast "Audio device changed"', targetSection: '#gallery-tray' },
      { control: 'Privacy & consent…', outcome: 'Privacy & Consent modal', targetSection: '#gallery-modals' },
      { control: 'Settings…', outcome: 'Settings window', targetSection: '#gallery-settings' },
      { control: 'Quit VaartaNotes', outcome: 'Quits (Quit confirm dialog if recording)', targetSection: '#gallery-modals' }
    ]
  },
  {
    surface: 'Overlay',
    rows: [
      { control: 'Pause / Stop icons', outcome: 'Pause/resume or Stop and save', targetSection: '#gallery-overlay' },
      { control: 'Compact/Full icon · Opacity · Drag handle', outcome: 'Toggles view · body opacity (40–100%) · move window', targetSection: '#gallery-overlay' },
      { control: '"Offline" pill / "0 bytes sent" chip', outcome: 'Opens Settings > Privacy & storage (proof card)', targetSection: '#gallery-settings' },
      { control: '"Hidden from screen capture" chip', outcome: 'Opens Settings > Overlay', targetSection: '#gallery-settings' },
      { control: 'Consent: "Copy script" / "Say it in chat"', outcome: 'Copies script; toast clears clipboard in 120 s or prompts paste in chat', targetSection: '#gallery-overlay' },
      { control: 'Consent: "I\'ve told everyone" / "Skip"', outcome: 'Hides banner; marks consent noted or tags "No consent noted"', targetSection: '#gallery-overlay' },
      { control: 'A- / A+ · "Jump to live"', outcome: 'Adjusts font size (10–32 px, Ctrl+0 resets) · scrolls to newest line', targetSection: '#gallery-overlay' },
      { control: 'Footer warning "No remote audio detected"', outcome: 'Opens Settings > Audio', targetSection: '#gallery-settings' }
    ]
  },
  {
    surface: 'Pill & Toasts',
    rows: [
      { control: 'Pill click or chevron', outcome: 'Restores full overlay', targetSection: '#gallery-pill' },
      { control: 'Toast "Open" (recording stopped)', outcome: 'Opens Library with that session selected', targetSection: '#gallery-library' },
      { control: 'Toast "Open Settings" (hotkey in use)', outcome: 'Opens Settings > Hotkeys', targetSection: '#gallery-settings' },
      { control: 'Toast "Revert"', outcome: 'Restores previous hotkeys', targetSection: '#gallery-settings' },
      { control: 'Toast "Model missing" action', outcome: 'Opens Settings > AI model', targetSection: '#gallery-settings' }
    ]
  },
  {
    surface: 'Library',
    rows: [
      { control: 'Search field & filter chips', outcome: 'Filters live (150 ms debounce) with phrases & prefix*', targetSection: '#gallery-library' },
      { control: 'Session card / Search hit snippet', outcome: 'Opens session detail and seeks audio to matched timestamp', targetSection: '#gallery-library' },
      { control: 'Transcript line click · Title click', outcome: 'Seeks audio to line time · inline rename', targetSection: '#gallery-library' },
      { control: 'Copy transcript', outcome: 'Copies transcript, toast "Copied. Clipboard clears in 60 s."', targetSection: '#gallery-toasts' },
      { control: 'Export (.md / .txt / .srt)', outcome: 'Native save dialog -> Export confirmation if cloud-synced path', targetSection: '#gallery-library' },
      { control: 'Delete', outcome: 'Delete session modal -> Deletion receipt toast', targetSection: '#gallery-modals' }
    ]
  },
  {
    surface: 'Onboarding & Settings',
    rows: [
      { control: 'Get started · Back · Next · Continue anyway', outcome: 'Advances wizard steps 1 -> 2 -> 3', targetSection: '#gallery-onboarding' },
      { control: 'Skip setup (any step)', outcome: 'Closes wizard -> Tray idle', targetSection: '#gallery-tray' },
      { control: '"Open Windows Settings"', outcome: 'Opens ms-settings:privacy-microphone', targetSection: '#gallery-onboarding' },
      { control: 'Done. Press Ctrl+Alt+R to try', outcome: 'Closes wizard, shows Try it hint on overlay', targetSection: '#gallery-overlay' },
      { control: 'Settings Tabs · "Run setup check"', outcome: 'Switches panels · jumps to Onboarding step 2', targetSection: '#gallery-settings' },
      { control: '"Open folder" · "Delete all data" · "Revert"', outcome: 'Opens %APPDATA%\\VaartaNotes · Delete all modal · restores hotkeys', targetSection: '#gallery-settings' }
    ]
  }
]

export const ClickMapSection: React.FC = () => (
  <div className="space-y-4">
    <div>
      <span className="eyebrow-kicker">Interaction directory</span>
      <h2
        className="font-serif-editorial mt-0.5 text-3xl font-normal"
        style={{ color: 'var(--text-primary)' }}
      >
        Click map
      </h2>
      <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
        Every interactive control across all surfaces and its exact destination.
      </p>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {CLICK_MAP_GROUPS.map((group) => (
        <div key={group.surface} className="onrecord-card-tactile overflow-hidden">
          <div
            className="px-4 py-3 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-dark-forest)',
              borderBottom: '1px solid var(--border-strong)',
              color: 'var(--text-on-dark)'
            }}
          >
            {group.surface}
          </div>
          <div className="space-y-1.5 p-3">
            {group.rows.map((row) => (
              <div
                key={row.control}
                className="onrecord-row-pill flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {row.control}
                </span>
                <span
                  className="inline-flex items-center gap-1.5"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <ArrowRight size={12} className="shrink-0" style={{ color: 'var(--accent-coral)' }} />
                  {row.targetSection ? (
                    <a
                      href={row.targetSection}
                      className="no-underline hover:underline"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {row.outcome}
                    </a>
                  ) : (
                    <span>{row.outcome}</span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  </div>
)
