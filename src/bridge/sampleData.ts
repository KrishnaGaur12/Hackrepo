import type {
  AppSettings,
  AudioDevice,
  HotkeyMap,
  Session,
  ToastItem,
  TranscriptEntry
} from './schemas'

export const BRAND = {
  name: 'OnRecord Desktop',
  shortName: 'OnRecord',
  tagline: 'On the record. Off the cloud.',
  subTagline: 'Live transcription that never leaves your laptop.',
  pitch:
    'OnRecord Desktop records your microphone and your meeting audio together and writes the transcript live. Zoom, Teams, Meet or a phone on speaker. Nothing leaves your laptop.',
  hackathonFooter: 'OnRecord Desktop · Built for VelloeHack',
  dataFolder: '%APPDATA%\\OnRecord',
  userDisplayName: 'Aarav',
  clientDisplayName: 'Meera',
  todayLabel: 'Dec 4, 2026',
  githubUrl: 'https://github.com/onrecord-desktop/onrecord'
} as const

export const CONSENT_SCRIPT =
  "Quick note: I'm recording this call for my own notes. The transcript stays on my laptop. Tell me if you'd rather I didn't."

export const DEFAULT_HOTKEYS: HotkeyMap = {
  startStop: 'Ctrl+Alt+R',
  pauseResume: 'Ctrl+Alt+P',
  stopSave: 'Ctrl+Alt+S',
  toggleOverlay: 'Ctrl+Alt+O',
  openLibrary: 'Ctrl+Alt+L',
  addBookmark: 'Ctrl+Alt+B'
}

export const HOTKEY_LABELS: Array<{ key: keyof HotkeyMap; label: string }> = [
  { key: 'startStop', label: 'Start / stop' },
  { key: 'pauseResume', label: 'Pause / resume' },
  { key: 'stopSave', label: 'Stop and save' },
  { key: 'toggleOverlay', label: 'Show / hide overlay' },
  { key: 'openLibrary', label: 'Open library' },
  { key: 'addBookmark', label: 'Add bookmark' }
]

export const SAMPLE_DEVICES: AudioDevice[] = [
  { id: 'mic-jabra', label: 'Jabra Evolve2 65', kind: 'microphone' },
  { id: 'mic-array', label: 'Built-in Array Microphone', kind: 'microphone' },
  { id: 'sys-jabra', label: 'Jabra Evolve2 65 (Speakers)', kind: 'system' },
  { id: 'sys-realtek', label: 'Realtek High Definition Audio', kind: 'system' }
]

export const SAMPLE_LIVE_ENTRIES: TranscriptEntry[] = [
  {
    id: 'e-1',
    kind: 'line',
    speaker: 'Remote',
    timestamp: '12:02',
    seconds: 722,
    text: 'Before we go further, can you walk me through the pricing for phase two?'
  },
  {
    id: 'e-2',
    kind: 'line',
    speaker: 'You',
    timestamp: '12:09',
    seconds: 729,
    text: 'Sure. Phase two is a fixed fee of eighteen thousand, covering discovery and the first build.'
  },
  {
    id: 'e-3',
    kind: 'line',
    speaker: 'Remote',
    timestamp: '12:21',
    seconds: 741,
    text: 'Does that include the integration with our CRM?'
  },
  {
    id: 'e-4',
    kind: 'line',
    speaker: 'You',
    timestamp: '12:26',
    seconds: 746,
    text: "Integration is a separate line item. I'll send a breakdown today."
  },
  {
    id: 'e-5',
    kind: 'overlap',
    timestamp: '12:34',
    seconds: 754,
    text: 'And the timeline for— / —about six weeks from kickoff.',
    overlapPair: {
      remoteText: 'And the timeline for—',
      youText: '—about six weeks from kickoff.',
      timestamp: '12:34',
      seconds: 754
    }
  },
  {
    id: 'e-6',
    kind: 'line',
    speaker: 'Remote',
    timestamp: '12:38',
    seconds: 758,
    text: 'Six weeks works. Can we lock the kickoff for the fifteenth?'
  },
  {
    id: 'e-7',
    kind: 'bookmark',
    timestamp: '12:41',
    seconds: 761,
    text: 'Bookmark added · 12:41',
    isBookmarked: true
  },
  {
    id: 'e-8',
    kind: 'partial',
    speaker: 'You',
    timestamp: '12:43',
    seconds: 763,
    text: 'Let me check my calendar and confirm by end of'
  }
]

export const SAMPLE_SESSIONS: Session[] = [
  {
    id: 'session-client-sync',
    title: 'Client sync · Dec 4',
    dateLabel: 'Dec 4 · 14:02',
    fullDateLabel: 'Dec 4, 2026 · 42:10 · base.en · Offline',
    createdAtIso: '2026-12-04T14:02:00',
    durationLabel: '42:10',
    durationSeconds: 2530,
    model: 'base.en',
    offline: true,
    consentNoted: true,
    hasBookmarks: true,
    entries: [
      {
        id: 'cs-0',
        kind: 'line',
        speaker: 'You',
        timestamp: '11:48',
        seconds: 708,
        text: 'Meera, thanks for joining. I have our phase one recap ready and the numbers for phase two.'
      },
      {
        id: 'cs-1',
        kind: 'line',
        speaker: 'Remote',
        timestamp: '12:02',
        seconds: 722,
        text: 'Before we go further, can you walk me through the pricing for phase two?'
      },
      {
        id: 'cs-2',
        kind: 'line',
        speaker: 'You',
        timestamp: '12:09',
        seconds: 729,
        text: 'Sure. Phase two is a fixed fee of eighteen thousand, covering discovery and the first build.'
      },
      {
        id: 'cs-3',
        kind: 'line',
        speaker: 'Remote',
        timestamp: '12:21',
        seconds: 741,
        text: 'Does that include the integration with our CRM?'
      },
      {
        id: 'cs-4',
        kind: 'line',
        speaker: 'You',
        timestamp: '12:26',
        seconds: 746,
        text: "Integration is a separate line item. I'll send a breakdown today."
      },
      {
        id: 'cs-5',
        kind: 'overlap',
        timestamp: '12:34',
        seconds: 754,
        text: 'And the timeline for— / —about six weeks from kickoff.',
        overlapPair: {
          remoteText: 'And the timeline for—',
          youText: '—about six weeks from kickoff.',
          timestamp: '12:34',
          seconds: 754
        }
      },
      {
        id: 'cs-6',
        kind: 'line',
        speaker: 'Remote',
        timestamp: '12:38',
        seconds: 758,
        text: 'Six weeks works. Can we lock the kickoff for the fifteenth?'
      },
      {
        id: 'cs-7',
        kind: 'bookmark',
        timestamp: '12:41',
        seconds: 761,
        text: 'Bookmark added · 12:41',
        isBookmarked: true
      },
      {
        id: 'cs-8',
        kind: 'line',
        speaker: 'You',
        timestamp: '12:43',
        seconds: 763,
        text: 'Let me check my calendar and confirm by end of day. I will include the pricing schedule too.'
      },
      {
        id: 'cs-9',
        kind: 'line',
        speaker: 'Remote',
        timestamp: '12:55',
        seconds: 775,
        text: 'Great, send that pricing sheet over before our finance check-in.'
      }
    ]
  },
  {
    id: 'session-pricing-review',
    title: 'Pricing review · Dec 3',
    dateLabel: 'Dec 3 · 11:15',
    fullDateLabel: 'Dec 3, 2026 · 31:05 · base.en · Offline',
    createdAtIso: '2026-12-03T11:15:00',
    durationLabel: '31:05',
    durationSeconds: 1865,
    model: 'base.en',
    offline: true,
    consentNoted: true,
    hasBookmarks: false,
    entries: [
      {
        id: 'pr-1',
        kind: 'line',
        speaker: 'You',
        timestamp: '04:12',
        seconds: 252,
        text: 'Let us compare the quarterly pricing tiers against the support hours Meera requested.'
      },
      {
        id: 'pr-2',
        kind: 'line',
        speaker: 'Remote',
        timestamp: '04:26',
        seconds: 266,
        text: 'We want predictable monthly billing without per-seat surprises.'
      },
      {
        id: 'pr-3',
        kind: 'line',
        speaker: 'You',
        timestamp: '04:41',
        seconds: 281,
        text: 'A capped retainer handles that cleanly. I will bring the revised pricing option tomorrow.'
      }
    ]
  },
  {
    id: 'session-kickoff-call',
    title: 'Kickoff call · Dec 1',
    dateLabel: 'Dec 1 · 09:30',
    fullDateLabel: 'Dec 1, 2026 · 58:22 · base.en · Offline',
    createdAtIso: '2026-12-01T09:30:00',
    durationSeconds: 3502,
    durationLabel: '58:22',
    model: 'base.en',
    offline: true,
    consentNoted: false,
    hasBookmarks: true,
    entries: [
      {
        id: 'kc-1',
        kind: 'line',
        speaker: 'Remote',
        timestamp: '01:18',
        seconds: 78,
        text: 'Our goal for Q1 is getting onboarding down from three weeks to five days.'
      },
      {
        id: 'kc-2',
        kind: 'line',
        speaker: 'You',
        timestamp: '01:30',
        seconds: 90,
        text: 'Understood. Let us map every handoff between your team and operations first.'
      },
      {
        id: 'kc-3',
        kind: 'bookmark',
        timestamp: '02:04',
        seconds: 124,
        text: 'Bookmark added · 02:04',
        isBookmarked: true
      },
      {
        id: 'kc-4',
        kind: 'line',
        speaker: 'Remote',
        timestamp: '02:15',
        seconds: 135,
        text: 'Meera will send over the historical ticket volume after this call.'
      }
    ]
  }
]

export const DEFAULT_SETTINGS: AppSettings = {
  audio: {
    microphoneId: 'mic-jabra',
    systemAudioId: 'sys-jabra',
    micPermission: 'granted'
  },
  hotkeys: { ...DEFAULT_HOTKEYS },
  previousHotkeys: null,
  hotkeyRevertSeconds: 0,
  overlay: {
    defaultSize: 'Default',
    opacity: 88,
    textSize: 14,
    highContrast: false,
    privacyMode: true
  },
  aiModel: {
    selection: 'Auto',
    resolvedModel: 'base.en',
    language: 'English',
    lastSpeedCheck: '0.21× real time',
    modelMissing: false
  },
  privacy: {
    offlineMode: true,
    remindConsent: true,
    keepAudioFiles: true,
    autoDeleteAfter: '30',
    lastCleanup: 'Dec 1',
    dataFolder: BRAND.dataFolder,
    encryptDataBuilt: false,
    encryptDataEnabled: false,
    encryptProgress: 64
  }
}

export const PRIVACY_CARDS = [
  {
    id: 'always-know',
    title: "You'll always know",
    body: 'A red indicator shows in the tray, on the taskbar and in the overlay whenever OnRecord records.'
  },
  {
    id: 'stays-local',
    title: 'Stays on this laptop',
    body: 'Audio and transcripts are stored in %APPDATA%\\OnRecord. Offline mode blocks outbound network traffic and counts every blocked request.'
  },
  {
    id: 'deleting',
    title: 'Deleting',
    body: 'Delete removes the audio, transcript and search entries, and shows a receipt.'
  },
  {
    id: 'honest-limits',
    title: 'Honest limits',
    body: 'On some SSDs, old files may remain recoverable by forensic tools or Windows backups until overwritten. Laws on recording differ. Telling participants is your responsibility.'
  }
] as const

export const GALLERY_ALL_TOASTS: ToastItem[] = [
  {
    id: 't-started',
    title: 'Recording started',
    body: 'Offline. Nothing leaves this laptop.',
    variant: 'default',
    durationMs: 5000,
    createdAt: 1
  },
  {
    id: 't-press-again',
    title: 'Press Ctrl+Alt+R again to stop',
    body: 'Within 3 seconds.',
    variant: 'warning',
    durationMs: 3000,
    createdAt: 2
  },
  {
    id: 't-stopped',
    title: 'Recording stopped',
    body: '42:10 saved to your library.',
    variant: 'success',
    durationMs: 5000,
    actionLabel: 'Open',
    actionType: 'open_library',
    sessionId: 'session-client-sync',
    createdAt: 3
  },
  {
    id: 't-device',
    title: 'Audio device changed',
    body: 'Now using Jabra Evolve2 65.',
    variant: 'default',
    durationMs: 5000,
    createdAt: 4
  },
  {
    id: 't-restarted',
    title: 'Transcriber restarted',
    body: 'Recording continued. A few seconds may be missing.',
    variant: 'warning',
    durationMs: 5000,
    createdAt: 5
  },
  {
    id: 't-disk',
    title: 'Disk space is low',
    body: 'Under 1 GB left. Free some space to keep recording.',
    variant: 'warning',
    durationMs: 5000,
    createdAt: 6
  },
  {
    id: 't-model',
    title: 'Model missing',
    body: 'Open Settings to reinstall it.',
    variant: 'warning',
    durationMs: 5000,
    actionLabel: 'Open Settings',
    actionType: 'open_settings_model',
    createdAt: 7
  },
  {
    id: 't-hotkey',
    title: 'Hotkey already in use',
    body: 'Ctrl+Alt+R is taken by another app.',
    variant: 'warning',
    durationMs: 5000,
    actionLabel: 'Open Settings',
    actionType: 'open_settings_hotkeys',
    createdAt: 8
  },
  {
    id: 't-copied',
    title: 'Copied',
    body: 'Clipboard clears in 60 s.',
    variant: 'success',
    durationMs: 5000,
    createdAt: 9
  },
  {
    id: 't-revert',
    title: 'Hotkeys changed',
    body: 'Revert in 0:52',
    variant: 'revert',
    durationMs: 60000,
    actionLabel: 'Revert',
    actionType: 'revert_hotkeys',
    createdAt: 10
  },
  {
    id: 't-moved',
    title: 'Overlay moved',
    body: 'Your display changed. Moved to your main screen.',
    variant: 'default',
    durationMs: 5000,
    createdAt: 11
  },
  {
    id: 't-deleted',
    title: 'Session deleted',
    body: 'Client sync · Dec 4. Removed: audio file, transcript, search entries. Dec 4, 14:32:08.',
    variant: 'receipt',
    durationMs: 8000,
    createdAt: 12
  }
]

export const GALLERY_OPTIONAL_AUTODETECT_TOAST: ToastItem = {
  id: 't-autodetect',
  title: 'Zoom meeting detected',
  body: 'Record this call?',
  variant: 'autodetect',
  durationMs: 8000,
  actionLabel: 'Record',
  secondaryActionLabel: 'Not now',
  tertiaryActionLabel: "Don't ask for Zoom",
  actionType: 'record_detected',
  createdAt: 13
}
