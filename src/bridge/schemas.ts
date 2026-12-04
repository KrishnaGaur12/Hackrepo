import { z } from 'zod'

export const SpeakerSchema = z.enum(['You', 'Remote'])
export type Speaker = z.infer<typeof SpeakerSchema>

export const OverlapPairSchema = z.object({
  remoteText: z.string(),
  youText: z.string(),
  timestamp: z.string(),
  seconds: z.number().nonnegative()
})

export const TranscriptEntrySchema = z.object({
  id: z.string(),
  kind: z.enum(['line', 'overlap', 'bookmark', 'partial']),
  speaker: SpeakerSchema.optional(),
  timestamp: z.string(),
  seconds: z.number().nonnegative(),
  text: z.string(),
  overlapPair: OverlapPairSchema.optional(),
  isBookmarked: z.boolean().optional()
})
export type TranscriptEntry = z.infer<typeof TranscriptEntrySchema>

export const ModelNameSchema = z.enum(['tiny.en', 'base.en', 'small.en'])
export type ModelName = z.infer<typeof ModelNameSchema>

export const SessionSchema = z.object({
  id: z.string(),
  title: z.string(),
  dateLabel: z.string(),
  fullDateLabel: z.string(),
  createdAtIso: z.string(),
  durationLabel: z.string(),
  durationSeconds: z.number().positive(),
  model: ModelNameSchema,
  offline: z.boolean(),
  consentNoted: z.boolean(),
  hasBookmarks: z.boolean(),
  entries: z.array(TranscriptEntrySchema)
})
export type Session = z.infer<typeof SessionSchema>

export const AudioDeviceSchema = z.object({
  id: z.string(),
  label: z.string(),
  kind: z.enum(['microphone', 'system'])
})
export type AudioDevice = z.infer<typeof AudioDeviceSchema>

export const HotkeyMapSchema = z.object({
  startStop: z.string(),
  pauseResume: z.string(),
  stopSave: z.string(),
  toggleOverlay: z.string(),
  openLibrary: z.string(),
  addBookmark: z.string()
})
export type HotkeyMap = z.infer<typeof HotkeyMapSchema>

export const SettingsTabSchema = z.enum([
  'audio',
  'hotkeys',
  'overlay',
  'ai-model',
  'privacy-storage'
])
export type SettingsTab = z.infer<typeof SettingsTabSchema>

export const AppSettingsSchema = z.object({
  audio: z.object({
    microphoneId: z.string(),
    systemAudioId: z.string(),
    micPermission: z.enum(['granted', 'blocked'])
  }),
  hotkeys: HotkeyMapSchema,
  previousHotkeys: HotkeyMapSchema.nullable(),
  hotkeyRevertSeconds: z.number().nonnegative(),
  overlay: z.object({
    defaultSize: z.enum(['Small', 'Default', 'Large']),
    opacity: z.number().min(40).max(100),
    textSize: z.number().min(10).max(32),
    highContrast: z.boolean(),
    privacyMode: z.boolean()
  }),
  aiModel: z.object({
    selection: z.enum(['Auto', 'tiny.en', 'base.en', 'small.en']),
    resolvedModel: ModelNameSchema,
    language: z.literal('English'),
    lastSpeedCheck: z.string(),
    modelMissing: z.boolean()
  }),
  privacy: z.object({
    offlineMode: z.boolean(),
    remindConsent: z.boolean(),
    keepAudioFiles: z.boolean(),
    autoDeleteAfter: z.enum(['Never', '7', '30', '90']),
    lastCleanup: z.string(),
    dataFolder: z.string(),
    encryptDataBuilt: z.boolean(),
    encryptDataEnabled: z.boolean(),
    encryptProgress: z.number().min(0).max(100)
  })
})
export type AppSettings = z.infer<typeof AppSettingsSchema>

export const RecorderStatusSchema = z.enum(['idle', 'recording', 'paused', 'stopped'])
export type RecorderStatus = z.infer<typeof RecorderStatusSchema>

export const OverlayFooterStateSchema = z.enum([
  'listening',
  'catching_up',
  'in_progress',
  'headset_tip',
  'no_remote_audio'
])
export type OverlayFooterState = z.infer<typeof OverlayFooterStateSchema>

export const OverlayErrorStateSchema = z.enum([
  'none',
  'recorder_unreachable',
  'no_microphone',
  'loading_model',
  'transcriber_restarted'
])
export type OverlayErrorState = z.infer<typeof OverlayErrorStateSchema>

export const RecorderSnapshotSchema = z.object({
  status: RecorderStatusSchema,
  elapsedSeconds: z.number().nonnegative(),
  compact: z.boolean(),
  overlayVisible: z.boolean(),
  minimizedToPill: z.boolean(),
  clickThrough: z.boolean(),
  consentBannerVisible: z.boolean(),
  consentBannerRemainingSec: z.number().min(0).max(30),
  consentNoted: z.boolean(),
  startFlashVisible: z.boolean(),
  tryItHintVisible: z.boolean(),
  footerState: OverlayFooterStateSchema,
  errorState: OverlayErrorStateSchema,
  lagSeconds: z.number().nonnegative(),
  blockedRequests: z.number().int().nonnegative(),
  bytesSent: z.literal(0),
  micLevel: z.number().min(0).max(1),
  remoteLevel: z.number().min(0).max(1),
  liveEntries: z.array(TranscriptEntrySchema),
  stopConfirmPending: z.boolean()
})
export type RecorderSnapshot = z.infer<typeof RecorderSnapshotSchema>

export const ToastVariantSchema = z.enum([
  'default',
  'warning',
  'success',
  'receipt',
  'revert',
  'autodetect'
])
export type ToastVariant = z.infer<typeof ToastVariantSchema>

export const ToastActionTypeSchema = z.enum([
  'open_library',
  'open_settings_hotkeys',
  'open_settings_model',
  'revert_hotkeys',
  'record_detected',
  'dismiss'
])

export const ToastItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  variant: ToastVariantSchema,
  durationMs: z.number().positive(),
  actionLabel: z.string().optional(),
  secondaryActionLabel: z.string().optional(),
  tertiaryActionLabel: z.string().optional(),
  actionType: ToastActionTypeSchema.optional(),
  sessionId: z.string().optional(),
  createdAt: z.number()
})
export type ToastItem = z.infer<typeof ToastItemSchema>

export const ActiveModalSchema = z.enum([
  'none',
  'delete_session',
  'delete_all',
  'quit_recording',
  'privacy_consent'
])
export type ActiveModal = z.infer<typeof ActiveModalSchema>

export const BridgeStatePayloadSchema = z.object({
  recorder: RecorderSnapshotSchema,
  settings: AppSettingsSchema,
  sessions: z.array(SessionSchema),
  devices: z.array(AudioDeviceSchema),
  toasts: z.array(ToastItemSchema),
  selectedSessionId: z.string().nullable(),
  activeSettingsTab: SettingsTabSchema,
  activeWindow: z.enum(['overview', 'overlay', 'pill', 'library', 'onboarding', 'settings']),
  activeModal: ActiveModalSchema,
  pendingDeleteSessionId: z.string().nullable(),
  onboardingCompleted: z.boolean(),
  onboardingStep: z.union([z.literal(1), z.literal(2), z.literal(3)])
})
export type BridgeStatePayload = z.infer<typeof BridgeStatePayloadSchema>

export interface ExportResult {
  exportedPath: string
  cloudSynced: boolean
  cancelled?: boolean
}
