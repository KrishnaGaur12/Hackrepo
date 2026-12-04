# 09-STEP-BY-STEP-BUILD-GUIDE.md — Vinxa Desktop: Complete Phase-by-Phase Build Process

> **Rule:** If it does not run live, it does not count. Every phase ends with a working build.
> **Estimated Total Build Time:** Scale to your window. Phases use **% of total time**; example assumes a 24-hour build window.

---

## Table of Contents

1. [Phase 0 — Pre-Build Setup & Environment](#phase-0--pre-build-setup--environment-0-5--hours-0-1)
2. [Phase 1 — Foundation & Contracts](#phase-1--foundation--contracts-5-15--hours-1-4)
3. [Phase 2 — Audio Capture Pipeline](#phase-2--audio-capture-pipeline-15-25--hours-4-6)
4. [Phase 3 — STT Integration & Transcription](#phase-3--stt-integration--transcription-25-35--hours-6-8)
5. [Phase 4 — First End-to-End Loop](#phase-4--first-end-to-end-loop-35-40--hours-8-10)
6. [Phase 5 — Live Overlay & Real-Time Display](#phase-5--live-overlay--real-time-display-40-50--hours-10-12)
7. [Phase 6 — Library, Search & Playback](#phase-6--library-search--playback-50-58--hours-12-14)
8. [Phase 7 — Privacy, Consent & Security Layers](#phase-7--privacy-consent--security-layers-58-68--hours-14-16)
9. [Phase 8 — Rollback & Recovery Systems](#phase-8--rollback--recovery-systems-68-75--hours-16-18)
10. [Phase 9 — Polish, Onboarding & Settings](#phase-9--polish-onboarding--settings-75-82--hours-18-20)
11. [Phase 10 — Testing, Benchmarking & Hardening](#phase-10--testing-benchmarking--hardening-82-90--hours-20-22)
12. [Phase 11 — Packaging, Installer & Clean-Machine Test](#phase-11--packaging-installer--clean-machine-test-90-95--hours-22-23)
13. [Phase 12 — Demo Freeze, Rehearsal & Submission](#phase-12--demo-freeze-rehearsal--submission-95-100--hours-23-24)

---

## Phase 0 — Pre-Build Setup & Environment (0–5% · Hours 0–1)

### Step 0.1 — Development Environment Setup
| # | Task | Command / Action | Verify |
|---|---|---|---|
| 0.1.1 | Install **Node.js LTS** (v20+) | Download from nodejs.org | `node -v` → v20.x.x |
| 0.1.2 | Install **Git** | Download from git-scm.com | `git --version` |
| 0.1.3 | Install **Visual Studio Build Tools** (for native modules) | `npm install -g windows-build-tools` or VS Installer → "Desktop development with C++" | `npm config get msvs_version` |
| 0.1.4 | Install **Python 3.10+** (for node-gyp, optional faster-whisper fallback) | Download from python.org | `python --version` |
| 0.1.5 | Install a code editor (VS Code recommended) | Extensions: ESLint, Prettier, Mermaid Preview | Editor opens |

### Step 0.2 — Repository Initialization
```bash
mkdir vinxa-desktop && cd vinxa-desktop
git init
```

### Step 0.3 — Create Folder Structure
```
vinxa-desktop/
├── README.md
├── docs/                          # Spec files (01–09)
├── package.json
├── tsconfig.json
├── electron-builder.yml
├── resources/
│   ├── bin/                       # whisper-server.exe + VERSION
│   ├── models/                    # ggml-base.en-q5_1.bin (gitignored)
│   └── icons/                     # tray-idle.ico, tray-rec.ico, tray-paused.ico
├── scripts/
│   ├── fetch-models.ps1
│   ├── verify-offline.ps1
│   ├── verify-security.ps1
│   ├── bench.ts
│   └── seed-demo-data.ts
├── src/
│   ├── main/
│   │   ├── index.ts
│   │   ├── tray.ts
│   │   ├── hotkeys.ts
│   │   ├── windows.ts
│   │   ├── ipc.ts
│   │   ├── session/               # stateMachine.ts, recorder.ts, recovery.ts
│   │   ├── audio/                 # wavWriter.ts, vad.ts, chunker.ts
│   │   ├── stt/                   # sidecar.ts, queue.ts, merger.ts, echoDedupe.ts
│   │   ├── db/                    # index.ts, repo.ts, migrations/
│   │   ├── privacy/               # consent.ts, deletion.ts, networkGuard.ts
│   │   └── addons/                # registry.ts
│   ├── preload/
│   │   └── bridge.ts
│   ├── renderer/
│   │   ├── capture/               # index.html, capture.ts, worklet.ts
│   │   ├── overlay/               # index.html, overlay.ts, styles.css
│   │   ├── library/               # index.html, library.ts, styles.css
│   │   └── onboarding/            # index.html, onboarding.ts
│   └── shared/
│       ├── types.ts
│       ├── ipcChannels.ts
│       └── defaults.ts
└── test/
    ├── fixtures/                  # Sample WAV files
    └── e2e/
```

### Step 0.4 — Initialize npm & Install Core Dependencies
```bash
npm init -y
npm install electron electron-builder better-sqlite3 uuid
npm install -D typescript @types/node @types/better-sqlite3 electron-rebuild
```

### Step 0.5 — Download whisper.cpp Server Binary
```powershell
# Run scripts/fetch-models.ps1
# Downloads whisper-server.exe (prebuilt) + base.en-q5_1 model
# Verifies SHA-256 hashes
.\scripts\fetch-models.ps1
```

### Step 0.6 — Create tray icons
- `tray-idle.ico` — Grey "V" icon
- `tray-rec.ico` — Red dot + "V" (for recording state)
- `tray-paused.ico` — Amber pause glyph

### ✅ Phase 0 Gate
- [ ] `npm install` completes without errors
- [ ] `npx electron --version` returns a valid version
- [ ] `whisper-server.exe` exists in `resources/bin/` with valid SHA-256
- [ ] `ggml-base.en-q5_1.bin` exists in `resources/models/`
- [ ] Folder structure matches the spec

---

## Phase 1 — Foundation & Contracts (5–15% · Hours 1–4)

> **Goal:** Define all shared contracts so all team members can work in parallel.

### Step 1.1 — Define Shared Types (`src/shared/types.ts`)
```ts
// Define these interfaces FIRST — everyone codes against them
export interface AudioFrame {
  ch: 'mic' | 'sys';
  t0: number;           // ms relative to session start
  pcm: Int16Array;      // 320 samples = 20ms at 16kHz
}

export interface Segment {
  id: number;
  sessionId: string;
  speaker: 'you' | 'remote';
  tStartMs: number;
  tEndMs: number;
  text: string;
  confidence?: number;
}

export interface Session {
  id: string;
  title: string | null;
  startedAt: number;    // epoch ms
  endedAt: number | null;
  durationMs: number | null;
  audioPath: string | null;
  model: string;
  offline: boolean;
  detectedApp: string | null;
  recovered: boolean;
  summary: string | null;
}

export type SessionState = 'idle' | 'recording' | 'paused' | 'stopping';

export interface AudioSource {
  start(): Promise<void>;
  stop(): Promise<void>;
  onFrame(cb: (f: AudioFrame) => void): void;
}

export interface SttEngine {
  transcribe(req: {
    pcm: Int16Array;
    lang?: string;
    prompt?: string;
    partial: boolean;
  }): Promise<{
    text: string;
    segments: { t0: number; t1: number; text: string }[];
  }>;
}

export interface Addon {
  id: string;
  init(ctx: AddonContext): void | Promise<void>;
  rollback?(ctx: AddonContext): void | Promise<void>;
  dispose(): void;
}
```

### Step 1.2 — Define IPC Channel Contracts (`src/shared/ipcChannels.ts`)
```ts
export const IPC = {
  // Audio
  AUDIO_FRAME: 'audio:frame',

  // Session lifecycle
  SESSION_START: 'session:start',
  SESSION_PAUSE: 'session:pause',
  SESSION_RESUME: 'session:resume',
  SESSION_STOP: 'session:stop',
  SESSION_STATE: 'session:state',

  // Transcript
  TRANSCRIPT_PARTIAL: 'transcript:partial',
  TRANSCRIPT_FINAL: 'transcript:final',

  // Library
  LIBRARY_LIST: 'library:list',
  LIBRARY_SEARCH: 'library:search',
  LIBRARY_GET: 'library:get',
  LIBRARY_DELETE: 'library:delete',
  LIBRARY_CHANGED: 'library:changed',

  // Settings
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set',

  // Consent
  CONSENT_ACK: 'consent:ack',
} as const;
```

### Step 1.3 — Define Default Settings (`src/shared/defaults.ts`)
```ts
export const DEFAULTS = {
  offlineMode: true,
  consentReminder: true,
  autoDeleteEnabled: false,
  autoDeleteDays: 30,
  model: 'base.en-q5_1',
  language: 'en',
  overlayOpacity: 0.9,
  overlayFontSize: 14,
  hotkeyStartStop: 'Ctrl+Alt+R',
  hotkeyPauseResume: 'Ctrl+Alt+P',
  hotkeyStopSave: 'Ctrl+Alt+S',
  hotkeyToggleOverlay: 'Ctrl+Alt+O',
  hotkeyOpenLibrary: 'Ctrl+Alt+L',
  maxRecordingDurationMs: 4 * 60 * 60 * 1000, // 4 hours
  vadSilenceDuration: 600,   // ms
  vadMaxChunk: 15000,        // ms
  vadMinChunk: 400,          // ms
  partialCadence: 1500,      // ms
};
```

### Step 1.4 — Create Database Migration (`src/main/db/migrations/001_init.sql`)
Copy the full schema from `02-ARCHITECTURE.md` §7:
- `sessions`, `segments`, `segments_fts`, `consent_log`, `settings`, `schema_migrations`
- All triggers for FTS5 sync
- `PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON;`

### Step 1.5 — Create Rollback Migration (`src/main/db/migrations/001_init_down.sql`)
```sql
DROP TRIGGER IF EXISTS seg_au;
DROP TRIGGER IF EXISTS seg_ad;
DROP TRIGGER IF EXISTS seg_ai;
DROP TABLE IF EXISTS segments_fts;
DROP TABLE IF EXISTS consent_log;
DROP TABLE IF EXISTS segments;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS settings;
DROP TABLE IF EXISTS schema_migrations;
```

### Step 1.6 — Database Initialization (`src/main/db/index.ts`)
| # | Task |
|---|---|
| 1.6.1 | Open/create `vinxa.db` at `%APPDATA%/Vinxa/vinxa.db` |
| 1.6.2 | Set PRAGMAs (`WAL`, `foreign_keys`, `secure_delete`) |
| 1.6.3 | Create `schema_migrations` table if not exists |
| 1.6.4 | Read all `migrations/*.sql` files, sort by version number |
| 1.6.5 | Apply unapplied migrations in order inside transactions |
| 1.6.6 | On migration failure → rollback transaction → restore from backup |
| 1.6.7 | Run `PRAGMA integrity_check` on startup |
| 1.6.8 | Export `getDb()` function for the rest of the app |

### Step 1.7 — Database Repository (`src/main/db/repo.ts`)
Implement parameterized query functions:
| Function | Query |
|---|---|
| `createSession(session)` | `INSERT INTO sessions ...` |
| `endSession(id, endedAt, durationMs)` | `UPDATE sessions SET ended_at=?, duration_ms=? WHERE id=?` |
| `getSession(id)` | `SELECT * FROM sessions WHERE id=?` |
| `listSessions(limit, offset)` | `SELECT * FROM sessions ORDER BY started_at DESC LIMIT ? OFFSET ?` |
| `insertSegment(segment)` | `INSERT INTO segments ...` (triggers update FTS5) |
| `searchSegments(query, limit)` | FTS5 `MATCH` with `snippet()` |
| `deleteSession(id)` | `DELETE FROM sessions WHERE id=?` (cascades) |
| `logConsent(sessionId, method)` | `INSERT INTO consent_log ...` |
| `getRecoverable()` | `SELECT * FROM sessions WHERE ended_at IS NULL` |

### Step 1.8 — Electron Main Entry Point (`src/main/index.ts`)
| # | Task |
|---|---|
| 1.8.1 | Single-instance lock (`app.requestSingleInstanceLock()`) |
| 1.8.2 | Set `app.setPath('userData', '%APPDATA%/Vinxa')` |
| 1.8.3 | Initialize database (Step 1.6) |
| 1.8.4 | Run crash recovery check (Phase 8) |
| 1.8.5 | Create system tray (placeholder) |
| 1.8.6 | Register global hotkeys (placeholder) |
| 1.8.7 | Set up IPC handlers (placeholder) |
| 1.8.8 | Spawn STT sidecar (placeholder) |

### Step 1.9 — Preload Bridge (`src/preload/bridge.ts`)
```ts
// contextBridge.exposeInMainWorld('vinxa', { ... })
// Expose ONLY the typed API — no fs, no net, no require
```

### Step 1.10 — TypeScript & Build Config
| File | Content |
|---|---|
| `tsconfig.json` | `target: ES2022`, `module: commonjs`, `strict: true`, `outDir: dist` |
| `package.json` scripts | `dev`, `build`, `start`, `smoke`, `fetch-models`, `db:rollback` |
| `.gitignore` | `node_modules/`, `dist/`, `resources/models/`, `*.wav` |

### ✅ Phase 1 Gate
- [ ] `npm run build` compiles TypeScript without errors
- [ ] `npm run dev` launches Electron with a blank window
- [ ] SQLite database created at `%APPDATA%/Vinxa/vinxa.db`
- [ ] All tables exist (`sessions`, `segments`, `segments_fts`, etc.)
- [ ] `PRAGMA integrity_check` returns `ok`
- [ ] Types compile: `AudioFrame`, `Segment`, `Session`, `SttEngine` all importable

---

## Phase 2 — Audio Capture Pipeline (15–25% · Hours 4–6)

> **Goal:** Capture system audio + mic as separate channels, produce PCM frames.

### Step 2.1 — Display Media Handler (Main process)
```ts
// src/main/windows.ts
// Register ONCE at startup:
session.defaultSession.setDisplayMediaRequestHandler(async (req, cb) => {
  const sources = await desktopCapturer.getSources({ types: ['screen'] });
  cb({ video: sources[0], audio: 'loopback' });
});
```

### Step 2.2 — Capture Renderer (`src/renderer/capture/`)
| # | Task | Detail |
|---|---|---|
| 2.2.1 | Create hidden `BrowserWindow` | `show: false`, `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false` |
| 2.2.2 | Acquire system audio | `navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })` → stop video tracks |
| 2.2.3 | Acquire mic audio | `navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 } })` |
| 2.2.4 | Create AudioContexts | `new AudioContext({ sampleRate: 16000 })` for each stream |
| 2.2.5 | Load AudioWorklet | `worklet.ts` processes audio in real-time |
| 2.2.6 | Emit frames via MessagePort | 20 ms frames (320 samples Int16) with `performance.now()` timestamp |

### Step 2.3 — AudioWorklet Processor (`src/renderer/capture/worklet.ts`)
| # | Task |
|---|---|
| 2.3.1 | Receive Float32 audio from `process()` method |
| 2.3.2 | Resample to 16 kHz mono (if source is different rate) |
| 2.3.3 | Convert Float32 → Int16 (`Math.max(-1, Math.min(1, sample)) * 0x7FFF`) |
| 2.3.4 | Buffer until 320 samples (20 ms) accumulated |
| 2.3.5 | Post `{ ch: 'mic'|'sys', t0, pcm: Int16Array }` to main thread via port |
| 2.3.6 | Validate output format every 100 frames (sample rate, channel count) |

### Step 2.4 — WAV Writer (`src/main/audio/wavWriter.ts`)
| # | Task |
|---|---|
| 2.4.1 | Create stereo WAV file: 16 kHz, 16-bit, L=You, R=Remote |
| 2.4.2 | Write WAV header with placeholder sizes |
| 2.4.3 | Append interleaved PCM frames incrementally |
| 2.4.4 | On stop: patch header with final file size + data chunk size |
| 2.4.5 | On crash recovery: repair header from file length |
| 2.4.6 | Calculate: ~115 MB/hour storage |

### Step 2.5 — Device Change Handling
| # | Task |
|---|---|
| 2.5.1 | Subscribe to `navigator.mediaDevices.ondevicechange` |
| 2.5.2 | On change: rebuild streams within 1 s |
| 2.5.3 | Insert `[audio device changed]` marker segment |
| 2.5.4 | If rebuild fails 3×: pause recording, show toast, keep existing data |

### Step 2.6 — Silence Sanity Check
- If system audio RMS is 0 for first 5 s → show overlay hint: "No remote audio detected: is the call output on the default device?"

### Step 2.7 — Security Controls for Capture
| # | Control |
|---|---|
| 2.7.1 | Capture renderer: `sandbox: true`, no `fs`, no `net` access |
| 2.7.2 | CSP on capture window: `connect-src 'self'` only |
| 2.7.3 | Frames zeroed in memory after WAV write + STT submission |
| 2.7.4 | Ring buffer max 60 s per channel; oldest dropped if consumer falls behind |

### ✅ Phase 2 Gate
- [ ] System audio (loopback) captured — verify by playing a YouTube video
- [ ] Mic audio captured — verify by speaking
- [ ] Both produce 16 kHz mono Int16 frames at 20 ms cadence
- [ ] WAV file written to `%APPDATA%/Vinxa/audio/` with correct stereo format
- [ ] WAV playable in any media player with You=Left, Remote=Right
- [ ] Device change handled without crash

> **⚠️ CRITICAL GATE:** If Chromium loopback fails on the target machine → **immediately** switch to native fallback (`vinxa-capture.exe` via NAudio/cpal). Do not proceed to Phase 3 without working capture.

---

## Phase 3 — STT Integration & Transcription (25–35% · Hours 6–8)

> **Goal:** Audio chunks go in, text comes out via whisper.cpp sidecar.

### Step 3.1 — Sidecar Supervisor (`src/main/stt/sidecar.ts`)
| # | Task | Detail |
|---|---|---|
| 3.1.1 | Generate auth token | `crypto.randomBytes(32).toString('hex')` per app launch |
| 3.1.2 | Pick random port | Find available port on `127.0.0.1` |
| 3.1.3 | Verify binary integrity | SHA-256 of `whisper-server.exe` against `resources/bin/VERSION` |
| 3.1.4 | Spawn sidecar | `child_process.spawn('whisper-server.exe', [...args])` with env `VINXA_STT_TOKEN` |
| 3.1.5 | Bind to loopback only | Args: `--host 127.0.0.1 --port <random>` |
| 3.1.6 | Health check | `GET http://127.0.0.1:<port>/` every 5 s |
| 3.1.7 | Restart on crash | Max 3 restarts per session; new auth token each time |
| 3.1.8 | Kill on app quit | `sidecar.kill()` in `app.on('before-quit')` |

### Step 3.2 — VAD (Voice Activity Detection) (`src/main/audio/vad.ts`)
| # | Task | Detail |
|---|---|---|
| 3.2.1 | Energy-based VAD (M1) | Calculate RMS per frame; threshold per channel |
| 3.2.2 | Speech start detection | 3 consecutive voiced frames (60 ms) + 300 ms pre-roll buffer |
| 3.2.3 | Speech end detection | 600 ms continuous silence → cut "final" chunk |
| 3.2.4 | Max chunk enforcement | Force-cut at 15 s at lowest-energy frame in last 2 s |
| 3.2.5 | Min chunk filtering | Drop chunks < 400 ms (clicks/breaths) |
| 3.2.6 | State machine | `SILENCE ↔ SPEECH` per channel |
| 3.2.7 | Store thresholds in settings | Resettable via Settings → "Reset VAD" |

### Step 3.3 — Chunker (`src/main/audio/chunker.ts`)
| # | Task |
|---|---|
| 3.3.1 | Receive VAD triggers (speech start/end) |
| 3.3.2 | Buffer PCM frames during speech |
| 3.3.3 | On speech end → produce `SttJob { ch, pcm, t0, kind: 'final' }` |
| 3.3.4 | Partial cadence: every 1.5 s during ongoing speech → produce `kind: 'partial'` job |
| 3.3.5 | Context prompt: last 200 chars of previous final text (same channel); clear after 30 s silence |

### Step 3.4 — STT Job Queue (`src/main/stt/queue.ts`)
| # | Task |
|---|---|
| 3.4.1 | Single-consumer queue (one whisper request at a time) |
| 3.4.2 | Priority: `final` > `partial` |
| 3.4.3 | Drop stale partials (newer partial for same utterance replaces queued one) |
| 3.4.4 | If queue depth > 3 finals → auto-disable partials, show "Catching up" in overlay |
| 3.4.5 | Job timeout: 30 s per chunk; kill and retry if exceeded |
| 3.4.6 | Send PCM as WAV to `POST http://127.0.0.1:<port>/inference` with auth token header |

### Step 3.5 — Hallucination Guards
| # | Guard | Action |
|---|---|---|
| 3.5.1 | Low RMS check | Skip jobs with mean RMS below noise floor |
| 3.5.2 | Blocklist | Drop outputs matching: `"Thank you."`, `"Thanks for watching"`, `"♪"`, empty brackets — when chunk < 1.5 s or low-energy |
| 3.5.3 | Whisper params | `temperature=0`, `no_speech_thold=0.6`, `suppress_non_speech_tokens=true` |
| 3.5.4 | Confidence filtering | Drop results below confidence threshold |

### Step 3.6 — Model Verification at Startup
| # | Task |
|---|---|
| 3.6.1 | Check SHA-256 of model file against manifest |
| 3.6.2 | If hash mismatch → refuse to load, try next smaller model |
| 3.6.3 | Fallback chain: `small.en` → `base.en` → `tiny.en` |
| 3.6.4 | Show toast if fallback activated: "Model corrupted — using fallback" |

### ✅ Phase 3 Gate
- [ ] Sidecar starts on `127.0.0.1` with random port and auth token
- [ ] Health check succeeds (`GET /` returns 200)
- [ ] Sending a WAV fixture to `/inference` returns JSON with text and segments
- [ ] VAD correctly detects speech start/end in test audio
- [ ] Chunker produces appropriately sized chunks (400 ms – 15 s)
- [ ] Auth token validated: request without token returns 401

---

## Phase 4 — First End-to-End Loop (35–40% · Hours 8–10)

> **Goal:** Press a key → capture audio → transcribe → save to DB → see text. This is M1.

### Step 4.1 — Session State Machine (`src/main/session/stateMachine.ts`)
```
State transitions: idle → recording ⇄ paused → stopping → idle
```
| # | Task |
|---|---|
| 4.1.1 | Implement state machine with `idle`, `recording`, `paused`, `stopping` states |
| 4.1.2 | Reject illegal transitions (log and ignore) |
| 4.1.3 | On `idle → recording`: create DB row, open WAV, start capture, show indicator |
| 4.1.4 | On `recording → paused`: release audio streams (OS mic indicator turns off) |
| 4.1.5 | On `paused → recording`: re-acquire streams |
| 4.1.6 | On `recording/paused → stopping`: flush VAD, drain STT queue (max 10 s), finalize WAV, write `ended_at` |
| 4.1.7 | Emit `session:state` to all renderers on every transition |

### Step 4.2 — Merger (`src/main/stt/merger.ts`)
| # | Task |
|---|---|
| 4.2.1 | Receive final/partial transcription results with channel info |
| 4.2.2 | Label: `mic` → `'you'`, `sys` → `'remote'` |
| 4.2.3 | Order by `t_start_ms` |
| 4.2.4 | **Write final segment to SQLite BEFORE emitting** `transcript:final` |
| 4.2.5 | Merge consecutive finals by same speaker within 2 s (visually, not in DB) |
| 4.2.6 | Mark overlapping speech with `⇄` indicator |

### Step 4.3 — Echo Dedupe (`src/main/stt/echoDedupe.ts`)
| # | Task |
|---|---|
| 4.3.1 | Compare "You" segments against "Remote" segments within ±1.5 s overlap |
| 4.3.2 | Calculate text similarity (token Jaccard or Levenshtein ratio) |
| 4.3.3 | If similarity ≥ 0.8 → suppress the "You" segment |
| 4.3.4 | Store deduped segments in shadow table for session-duration review |

### Step 4.4 — System Tray (`src/main/tray.ts`)
| # | Task |
|---|---|
| 4.4.1 | Create tray with idle icon (grey "V") |
| 4.4.2 | Right-click context menu (Start/Stop, Pause, Show overlay, Library, Quit) |
| 4.4.3 | Update icon based on session state (grey/red/amber) |
| 4.4.4 | Left-click: toggle overlay |
| 4.4.5 | Tooltip shows current state + elapsed time |

### Step 4.5 — Global Hotkeys (`src/main/hotkeys.ts`)
| Hotkey | Action |
|---|---|
| `Ctrl+Alt+R` | Start/Stop toggle (with 3 s double-press safety for stop) |
| `Ctrl+Alt+P` | Pause/Resume |
| `Ctrl+Alt+S` | Stop and save (immediate) |
| `Ctrl+Alt+O` | Toggle overlay |
| `Ctrl+Alt+L` | Open library |

| # | Task |
|---|---|
| 4.5.1 | Register with `globalShortcut.register()` |
| 4.5.2 | On conflict: show toast, offer rebind in settings |
| 4.5.3 | Persist custom bindings in `settings` table |
| 4.5.4 | Unregister all on quit |

### Step 4.6 — IPC Wiring (`src/main/ipc.ts`)
| # | Task |
|---|---|
| 4.6.1 | Register all `ipcMain.handle` and `ipcMain.on` handlers |
| 4.6.2 | Validate sender `webContents.id` against registered windows |
| 4.6.3 | Validate payloads against Zod schemas |
| 4.6.4 | Route `audio:frame` via MessagePort (not JSON IPC) |
| 4.6.5 | Log security violations (invalid sender, malformed payload) |

### Step 4.7 — Wire Everything Together
```
Hotkey → State Machine → Start Capture → Frames → VAD → Chunker → Queue → Sidecar → Merger → DB + Overlay
```

### ✅ Phase 4 Gate — **THIS IS THE MOST CRITICAL GATE**
- [ ] Press `Ctrl+Alt+R` → recording starts
- [ ] Play a YouTube video + speak into mic
- [ ] Both sides transcribed with correct You/Remote labels
- [ ] Segments saved in SQLite (`SELECT * FROM segments`)
- [ ] WAV file saved with stereo audio (L=You, R=Remote)
- [ ] Press `Ctrl+Alt+S` → recording stops cleanly
- [ ] Tray icon reflects state changes (grey → red → grey)

> **🎉 Congratulations! You have a working transcription engine. Everything after this is improvement.**

---

## Phase 5 — Live Overlay & Real-Time Display (40–50% · Hours 10–12)

> **Goal:** Beautiful floating overlay showing live transcript.

### Step 5.1 — Overlay Window (`src/main/windows.ts`)
| Property | Value |
|---|---|
| Frame | `false` (frameless) |
| Transparent | `true` |
| Always on top | `'screen-saver'` level |
| Skip taskbar | `true` |
| Focusable | `false` (never steals focus) |
| Default size | 420×260 px, bottom-right |
| Sandbox | `true` |
| CSP | Strict (no remote content) |

### Step 5.2 — Overlay Layout (`src/renderer/overlay/`)
| Component | Detail |
|---|---|
| **Header (always visible)** | `● REC 00:12:31` (pulsing) · `🔒 Offline` badge · level meters · ⏸ ■ buttons · opacity slider · drag handle |
| **Transcript body** | Auto-scrolling list, newest at bottom |
| **Speaker labels** | You = right-aligned / blue · Remote = left-aligned / teal |
| **Partials** | Grey italic; replaced by final in-place (no layout jump) |
| **Overlap marker** | `⇄` for simultaneous speech |
| **Footer** | Status: "Listening…", "Catching up…", device warnings |

### Step 5.3 — Overlay Behaviour
| # | Task |
|---|---|
| 5.3.1 | Scroll lock: user scroll-up pauses auto-scroll; "↓ Jump to live" pill appears |
| 5.3.2 | Compact mode: last 3 lines, 60% opacity |
| 5.3.3 | Full mode: complete transcript |
| 5.3.4 | Click-through: `Ctrl+Alt+O` twice makes body mouse-transparent, header stays interactive |
| 5.3.5 | Font size A−/A+ (min 10px, max 32px; Ctrl+0 resets) |
| 5.3.6 | Remember position/size per display |
| 5.3.7 | Re-home on display unplug (nearest visible display) |

### Step 5.4 — Recording Indicator
| # | Task |
|---|---|
| 5.4.1 | Header `● REC` **cannot be hidden or set to 0 opacity** |
| 5.4.2 | If overlay closed during recording → 28 px "REC pill" remains always-on-top |
| 5.4.3 | Windows taskbar overlay icon (`win.setOverlayIcon`) shows red dot |
| 5.4.4 | Indicator driven by actual capture state, not UI state |
| 5.4.5 | Watchdog: if tracks live but indicator off → force-stop capture within 1 s |

### Step 5.5 — Overlay Security
| # | Control |
|---|---|
| 5.5.1 | Transcript text via `textContent` only (never `innerHTML`) |
| 5.5.2 | `setContentProtection(true)` when "Privacy mode" enabled |
| 5.5.3 | Auto-hide on Windows lock screen; re-show on unlock if recording |
| 5.5.4 | No transcript text in OS notifications |

### ✅ Phase 5 Gate
- [ ] Overlay floats above all apps including full-screen Zoom/Teams
- [ ] Live transcript appears with ≤ 2.5 s lag
- [ ] You/Remote labels correct with visual distinction
- [ ] Partials shown in grey, replaced by finals without jump
- [ ] REC indicator visible in tray + overlay + taskbar at all times
- [ ] Overlay never steals focus from the meeting app
- [ ] Font resize works; position persists after restart

---

## Phase 6 — Library, Search & Playback (50–58% · Hours 12–14)

> **Goal:** Browse past sessions, search, play back audio.

### Step 6.1 — Library Window (`src/renderer/library/`)
| # | Task |
|---|---|
| 6.1.1 | Create `BrowserWindow` (normal, not always-on-top) |
| 6.1.2 | Layout: left = session list; right = detail; top = search box (autofocus) |
| 6.1.3 | `sandbox: true`, `contextIsolation: true`, strict CSP |

### Step 6.2 — Session List
| # | Task |
|---|---|
| 6.2.1 | Fetch sessions via `library:list` IPC |
| 6.2.2 | Display: title, date/time, duration, first-line snippet |
| 6.2.3 | Virtualised list for performance (100+ sessions) |
| 6.2.4 | Load 100 sessions in < 100 ms |
| 6.2.5 | Empty state: "No sessions yet: press Ctrl+Alt+R on your next call." |

### Step 6.3 — Full-Text Search (FTS5)
| # | Task |
|---|---|
| 6.3.1 | Search box with 150 ms debounce |
| 6.3.2 | Support: words, `"phrases"`, prefix `pric*` |
| 6.3.3 | Filter chips: `You`/`Remote`, date range |
| 6.3.4 | Results grouped by session with highlighted snippets (`<mark>`) |
| 6.3.5 | Click result → opens session, scrolls to timestamp, seeks audio |
| 6.3.6 | Search < 200 ms for 100 sessions |
| 6.3.7 | Sanitize FTS5 special characters in input (prevent SQL injection) |

### Step 6.4 — Session Detail View
| # | Task |
|---|---|
| 6.4.1 | Full transcript with speaker chips and timestamps |
| 6.4.2 | Click a line → seek audio to that timestamp |
| 6.4.3 | Audio playback with You/Remote solo toggles |
| 6.4.4 | Inline rename (auto-title: `<detected app> · <date>`) |
| 6.4.5 | Export buttons: `.md`, `.txt`, `.srt` |
| 6.4.6 | Copy transcript to clipboard (auto-clear after 60 s) |
| 6.4.7 | Delete session button (→ Phase 7 deletion flow) |

### Step 6.5 — Audio Playback
| # | Task |
|---|---|
| 6.5.1 | Load stereo WAV from `%APPDATA%/Vinxa/audio/<id>.wav` |
| 6.5.2 | Play/Pause controls |
| 6.5.3 | Solo toggles: You (Left channel) / Remote (Right channel) |
| 6.5.4 | Seek by clicking transcript lines |
| 6.5.5 | Waveform display (nice-to-have) |

### Step 6.6 — Export Security
| # | Control |
|---|---|
| 6.6.1 | Warn if export path is a cloud-synced folder (OneDrive, Dropbox, Google Drive) |
| 6.6.2 | No deep-linking or URL-based access to sessions |

### ✅ Phase 6 Gate
- [ ] Library lists all past sessions with correct metadata
- [ ] Search finds "pricing" across 100 seeded sessions in < 200 ms
- [ ] Click search result → session opens, scrolls to match, audio seeks to ±1 s
- [ ] Audio playback with solo channels works
- [ ] Export produces valid `.md`/`.txt`/`.srt` files
- [ ] Empty state shown when no sessions exist

---

## Phase 7 — Privacy, Consent & Security Layers (58–68% · Hours 14–16)

> **Goal:** Full privacy controls, consent flow, deletion, network guard, all security layers.

### Step 7.1 — Consent Banner (`src/main/privacy/consent.ts`)
| # | Task |
|---|---|
| 7.1.1 | On every recording start → show pre-record toast in overlay (8 s) |
| 7.1.2 | Toast text: "Tell participants you're recording. [Copy script] [I've informed everyone] [Skip]" |
| 7.1.3 | "Copy script" → clipboard: "Heads-up: I'm recording and transcribing this call on my laptop for my own notes. The audio stays on my device. Is everyone okay with that?" |
| 7.1.4 | Recording starts immediately (not blocked by consent UI) |
| 7.1.5 | Banner pinned for first 30 s unless acknowledged |
| 7.1.6 | Log choice to `consent_log` table: `banner_ack`, `script_copied`, `skipped` |
| 7.1.7 | `skipped` sessions show "no consent noted" tag in Library |
| 7.1.8 | Mid-call reminder at 5 min (optional setting): "Recording in progress" |
| 7.1.9 | Clipboard auto-clear: consent script cleared after 120 s |

### Step 7.2 — Network Guard (`src/main/privacy/networkGuard.ts`)
| # | Task |
|---|---|
| 7.2.1 | Offline mode ON (default): `session.webRequest.onBeforeRequest` blocks all except `file://`, `devtools://`, `http://127.0.0.1:<sidecarPort>` |
| 7.2.2 | CSP: `connect-src 'self' http://127.0.0.1:*` |
| 7.2.3 | Disable auto-updater when offline |
| 7.2.4 | Live counters: blocked requests count + bytes sent (must = 0) |
| 7.2.5 | Show `🔒 Offline` badge in overlay header |
| 7.2.6 | Settings → Privacy shows: "Network requests blocked: N · Bytes sent: 0" |
| 7.2.7 | DNS leak prevention: block DNS prefetch |
| 7.2.8 | Fail closed: if guard init fails → block all network |

### Step 7.3 — Permanent Deletion (`src/main/privacy/deletion.ts`)
| # | Task |
|---|---|
| 7.3.1 | **Single session delete:** confirm dialog → soft-delete (30 s undo window) → permanent delete |
| 7.3.2 | Permanent delete steps: zero-fill WAV → `fsync` → `unlink` → `DELETE FROM sessions WHERE id=?` (cascades) → `secure_delete` zeros freed pages → FTS5 optimize → WAL checkpoint → optional VACUUM |
| 7.3.3 | Refuse deletion if session is currently recording |
| 7.3.4 | **Delete all data:** type "DELETE" to confirm → 10 s countdown with cancel → stop any session → zero + remove `audio/` → close DB → overwrite + remove DB files → remove logs/settings → relaunch into onboarding |
| 7.3.5 | **Auto-delete:** daily check at launch; sessions older than N days deleted; "pinned" sessions exempt |
| 7.3.6 | Sessions approaching auto-delete threshold (< 24 hrs) show warning badge in Library |
| 7.3.7 | Emit `library:changed` after deletion |
| 7.3.8 | Toast: "Session permanently deleted" (or "Undo" during 30 s window) |

### Step 7.4 — Data Folder Security
| # | Task |
|---|---|
| 7.4.1 | Create `%APPDATA%/Vinxa/` with user-only ACL |
| 7.4.2 | Windows: `icacls "%APPDATA%\Vinxa" /inheritance:r /grant:r "%USERNAME%:(OI)(CI)F"` |
| 7.4.3 | Verify ACL at every startup; fix if changed |

### Step 7.5 — IPC Security Hardening
| # | Task |
|---|---|
| 7.5.1 | Channel allowlist: only defined channels in `ipcChannels.ts` accepted |
| 7.5.2 | Sender validation: check `webContents.id` on every handler |
| 7.5.3 | Payload validation: Zod schemas for every channel |
| 7.5.4 | `Object.freeze` on all payloads crossing preload boundary |
| 7.5.5 | Log all security violations to audit log |

### Step 7.6 — Audit Logging
| # | Task |
|---|---|
| 7.6.1 | Log file at `%APPDATA%/Vinxa/logs/security.log` |
| 7.6.2 | Log: session lifecycle, consent actions, deletions, settings changes, security violations, sidecar lifecycle |
| 7.6.3 | NEVER log transcript text, audio data, or search queries |
| 7.6.4 | Rotation: max 5 × 10 MB; user-only ACL; auto-purge after 30 days |
| 7.6.5 | Viewable via Settings → Privacy → "View security log" |

### Step 7.7 — Privacy Verification Script (`scripts/verify-offline.ps1`)
```powershell
# Get Vinxa and whisper PIDs
# Run Get-NetTCPConnection -OwningProcess <pids>
# Assert: no non-loopback remote addresses
# Assert: bytes sent = 0
```

### ✅ Phase 7 Gate
- [ ] Consent banner appears on every recording start and logs the action
- [ ] Offline mode blocks all network; bytes sent = 0 during 10-min session
- [ ] `verify-offline.ps1` passes with Wi-Fi ON and offline mode ON
- [ ] Single-session delete: file gone, 0 DB rows, FTS5 returns 0 results for unique word
- [ ] "Delete all data" wipes everything and relaunches into onboarding
- [ ] Auto-delete removes old sessions; pinned sessions preserved
- [ ] Soft-delete undo works within 30 s window
- [ ] `%APPDATA%/Vinxa/` ACL restricts to current user only
- [ ] Security audit log contains entries for all lifecycle events

---

## Phase 8 — Rollback & Recovery Systems (68–75% · Hours 16–18)

> **Goal:** The app survives crashes, bad updates, and user mistakes gracefully.

### Step 8.1 — Crash Recovery (`src/main/session/recovery.ts`)
| # | Task |
|---|---|
| 8.1.1 | On boot: query `SELECT * FROM sessions WHERE ended_at IS NULL` |
| 8.1.2 | For each recovered session: repair WAV header from file length |
| 8.1.3 | Mark `recovered=1` in DB |
| 8.1.4 | Show toast: "A previous session was recovered — review in Library" |
| 8.1.5 | Re-transcribe option: Library → Session → "Re-transcribe" (batch from WAV) |

### Step 8.2 — Database Migration Rollback
| # | Task |
|---|---|
| 8.2.1 | Every migration `NNN_name.sql` has a `NNN_name_down.sql` counterpart |
| 8.2.2 | Before applying any migration: backup DB to `vinxa.db.backup-<version>-<timestamp>` |
| 8.2.3 | Each migration runs inside `BEGIN IMMEDIATE … COMMIT` |
| 8.2.4 | On failure: `ROLLBACK` transaction; restore from backup if DB corrupted |
| 8.2.5 | `npm run db:rollback` command: execute latest `_down.sql`, decrement `schema_migrations` |
| 8.2.6 | Settings → Advanced → "Rollback last migration" (UI access) |

### Step 8.3 — Configuration Recovery
| # | Task |
|---|---|
| 8.3.1 | Before bulk settings change: export to `settings-backup-<timestamp>.json` |
| 8.3.2 | Individual setting undo: `previous_value` stored; undo toast for 60 s |
| 8.3.3 | Factory reset: restore `defaults.ts` values; backup created first; sessions/audio NOT deleted |
| 8.3.4 | Settings validated against schema on every read; invalid → replaced with defaults |
| 8.3.5 | Hotkey conflicts detected on startup; fallback to defaults for conflicting keys |

### Step 8.4 — Sidecar Recovery
| # | Task |
|---|---|
| 8.4.1 | Auto-restart on crash (max 3× per session, 2 s delay) |
| 8.4.2 | New auth token generated on each restart |
| 8.4.3 | Pending STT queue replayed after restart |
| 8.4.4 | Model fallback chain: `small.en` → `base.en` → `tiny.en` |
| 8.4.5 | Version mismatch → refuse to start; prompt reinstall |

### Step 8.5 — Audio Pipeline Recovery
| # | Task |
|---|---|
| 8.5.1 | Device loss: attempt re-acquire within 1 s; 3 failures → pause recording, keep data |
| 8.5.2 | Sample rate mismatch: rebuild AudioContext; replay buffered frames |
| 8.5.3 | WAV corruption: repair header from file length; keep partial data |
| 8.5.4 | Total STT failure: audio WAV continues recording; re-transcribe later from WAV |

### Step 8.6 — UI State Recovery
| # | Task |
|---|---|
| 8.6.1 | Overlay position validated against display geometry on every show |
| 8.6.2 | Out-of-bounds windows re-homed to primary display center |
| 8.6.3 | Library filter/sort state persisted in `sessionStorage`; restored on reopen |
| 8.6.4 | Onboarding progress tracked in settings; resume from last step on relaunch |

### Step 8.7 — Deployment Rollback
| # | Task |
|---|---|
| 8.7.1 | Installer writes version to `HKCU\Software\Vinxa\Version`; previous version stored |
| 8.7.2 | If app crashes 3× within 60 s after update → auto-revert to previous version |
| 8.7.3 | DB version checked against app version; if DB ahead → rollback migrations |
| 8.7.4 | Portable zip option: runs alongside installed version |

### ✅ Phase 8 Gate
- [ ] Kill the app mid-recording → relaunch → recovered session in Library with audio intact
- [ ] Run `npm run db:rollback` → migration reverted; app still works
- [ ] Corrupt a setting → app restores defaults on next launch
- [ ] Kill sidecar → restarts within 2 s → pending jobs completed
- [ ] Unplug headset mid-recording → device re-acquired → recording continues
- [ ] Soft-delete undo restores session fully (segments + audio + FTS5)

---

## Phase 9 — Polish, Onboarding & Settings (75–82% · Hours 18–20)

> **Goal:** A stranger can use it in 3 minutes without help.

### Step 9.1 — Onboarding Flow (`src/renderer/onboarding/`)
| Screen | Content | Action |
|---|---|---|
| **1. Welcome** | "Every call, every app, one transcript." | Button: *Get started* |
| **2. Permissions & Check** | Mic permission prompt; live meters for Mic + System Audio; "Play a sound / say hello" test; green ticks required | Device detection + headset recommendation |
| **3. Model Check** | Verify `base.en` present; run 10 s benchmark; auto-select model; progress bar | No network needed |
| **4. Privacy & Hotkeys** | Consent reminder explanation; hotkey cheat sheet; Offline mode toggle (default ON) | Button: *Done: press Ctrl+Alt+R to try* |

| # | Task |
|---|---|
| 9.1.1 | 4 screens, skippable, ≤ 3 min total |
| 9.1.2 | On completion: overlay appears with sample "Try it" hint |
| 9.1.3 | Re-run via Settings → "Run setup check" |
| 9.1.4 | Progress tracked in settings; resume from last step if interrupted |

### Step 9.2 — Settings Window
| Setting Group | Items |
|---|---|
| **Devices** | Mic selector, System audio selector (submenu) |
| **Hotkeys** | Rebind all 5 hotkeys; conflict detection; revert button |
| **Overlay** | Size, opacity, font size, compact/full mode |
| **Transcription** | Model (auto/tiny/base/small), language, VAD thresholds, "Reset VAD" |
| **Privacy** | Offline mode toggle, consent reminder on/off, view security log, verify offline |
| **Storage** | Data folder path (read-only + "Open folder"), auto-delete toggle + days, "Delete all data" |
| **Advanced** | Rollback last migration, factory reset, export settings, import settings |
| **About** | Version, licenses, GitHub link |

### Step 9.3 — Notifications (toasts)
| Event | Toast Content |
|---|---|
| Recording started | "● Recording started" (1.5 s) |
| Recording stopped | "Recording saved (12:31)" + "Open" link |
| Device changed | "Audio device changed" |
| Sidecar restarted | "Transcription engine restarted" |
| Disk space < 1 GB | "Low disk space — recording may stop" |
| Hotkey conflict | "Ctrl+Alt+R is used by another app" |
| Model missing | "Transcription model not found" |

**Rule:** Never include transcript text in OS-level notifications.

### Step 9.4 — Accessibility
| # | Task |
|---|---|
| 9.4.1 | Keyboard-reachable controls in all windows |
| 9.4.2 | ARIA roles: transcript = `role="log"`, `aria-live="polite"` |
| 9.4.3 | Color is never the only state signal (text + icon always paired) |
| 9.4.4 | High-contrast theme option |
| 9.4.5 | Minimum text size 14 px |
| 9.4.6 | DPI scaling support; multi-monitor support |

### ✅ Phase 9 Gate
- [ ] Non-team member records and sees transcript within 3 min, unaided
- [ ] Onboarding completes in ≤ 4 screens
- [ ] All settings save and persist across restart
- [ ] Hotkey rebinding works; conflicts detected
- [ ] Toasts appear for all listed events; none contain transcript text
- [ ] Keyboard navigation works in all windows

---

## Phase 10 — Testing, Benchmarking & Hardening (82–90% · Hours 20–22)

> **Goal:** Prove it works. Measure accuracy. Fix the worst thing.

### Step 10.1 — Record Benchmark Fixtures
| Fixture | Scenario | Duration |
|---|---|---|
| F1 | Clean 2-person call, headset | 3 min |
| F2 | Accented speaker (non-native) | 3 min |
| F3 | Background noise (café/keyboard/fan) | 3 min |
| F4 | Crosstalk / interruptions | 3 min |
| F5 | Laptop speakers + mic (echo) | 3 min |
| F6 | Domain jargon (consulting terms, numbers) | 2 min |
| F7 | Live real call (Zoom/Teams/Meet) | 10 min |

### Step 10.2 — Run Benchmarks (`scripts/bench.ts`)
| Metric | Target | How |
|---|---|---|
| WER (clean) | ≤ 10% | `jiwer` or custom; normalize text |
| WER (noisy/accented) | ≤ 25% | Same method |
| Final-segment latency p50 | ≤ 2.5 s | `t_text_emitted − t_speech_end` |
| Speaker label accuracy | ≥ 95% | Correct labels ÷ total segments |
| Search latency (100 sessions) | < 200 ms | Timed FTS5 query |
| RTF per channel | ≤ 0.35 | STT wall time ÷ chunk duration |

### Step 10.3 — Fix-the-Worst-One Loop (max 3 iterations)
```
1. Sort results by (WER × importance)
2. Identify single worst bottleneck
3. Apply ONE change (model/VAD/chunk length/prompt/echo dedupe)
4. Re-run same fixture
5. Log before/after in benchmark table
6. Repeat (max 3×)
```

### Step 10.4 — Security Testing
| # | Test | Expected |
|---|---|---|
| 10.4.1 | Fuzz IPC: send 100 random payloads to each channel | All rejected; no crashes |
| 10.4.2 | Request sidecar without auth token | 401 response |
| 10.4.3 | `verify-offline.ps1` with Wi-Fi ON, offline mode ON | 0 non-loopback connections |
| 10.4.4 | `PRAGMA integrity_check` after 60-min session | Returns `ok` |
| 10.4.5 | Kill app mid-recording; relaunch | Session recovered; WAV intact |
| 10.4.6 | Delete session; search for unique word | 0 results |
| 10.4.7 | Check `%APPDATA%/Vinxa/` ACL | User-only access |
| 10.4.8 | Verify no transcript text in log files | `grep` returns 0 |

### Step 10.5 — Stability Testing
| # | Test | Target |
|---|---|---|
| 10.5.1 | 60-minute continuous recording | No crash; memory < 1.5 GB |
| 10.5.2 | 100 sessions in library | List loads < 100 ms |
| 10.5.3 | Rapid start/stop (10× in 1 min) | No crash; all sessions saved |
| 10.5.4 | Kill sidecar during recording | Restarts; no data loss |
| 10.5.5 | Unplug headset during recording | Re-acquires; continues |

### Step 10.6 — Commit Benchmark Results
Save to `docs/benchmark-YYYYMMDD.md` with the full results table.

### ✅ Phase 10 Gate
- [ ] All benchmark targets met (or documented gaps with fixes applied)
- [ ] 5/5 crash-free 60-minute recordings
- [ ] Security tests all pass
- [ ] Fix-the-worst-one loop completed (≤ 3 iterations logged)
- [ ] Benchmark results committed to `docs/`

---

## Phase 11 — Packaging, Installer & Clean-Machine Test (90–95% · Hours 22–23)

> **Goal:** Installable on a fresh Windows machine.

### Step 11.1 — Electron Builder Config (`electron-builder.yml`)
```yaml
appId: com.vinxa.desktop
productName: Vinxa
directories:
  output: release
win:
  target:
    - nsis
    - portable
  icon: resources/icons/tray-idle.ico
nsis:
  oneClick: false
  allowToChangeInstallationDirectory: true
extraResources:
  - from: resources/bin/
    to: bin/
  - from: resources/models/
    to: models/
```

### Step 11.2 — Build Steps
```bash
# 1. Clean build
npm run build

# 2. Rebuild native modules for Electron
npx electron-rebuild

# 3. Package
npx electron-builder --win --x64

# 4. Output: release/Vinxa-Setup-1.0.0.exe + release/Vinxa-1.0.0-portable.exe
```

### Step 11.3 — Clean-Machine Test
| # | Step | Verify |
|---|---|---|
| 11.3.1 | Fresh Windows 10/11 VM or clean user account | No prior Vinxa install |
| 11.3.2 | Run installer (or extract portable zip) | Installs without errors |
| 11.3.3 | Launch Vinxa | Onboarding appears |
| 11.3.4 | Complete onboarding | ≤ 3 min |
| 11.3.5 | Record a call (Zoom/Teams/Meet) | Transcript appears |
| 11.3.6 | Search in library | Results found |
| 11.3.7 | Delete a session | Fully removed |
| 11.3.8 | Turn Wi-Fi off | Transcription continues |

### Step 11.4 — Code Signing (optional but recommended)
| # | Task |
|---|---|
| 11.4.1 | Sign `Vinxa-Setup.exe` with code-signing certificate |
| 11.4.2 | Sign `whisper-server.exe` |
| 11.4.3 | Test on demo laptop: no SmartScreen warning |

### Step 11.5 — README Finalization
| # | Section |
|---|---|
| 11.5.1 | Title, tagline, 1-paragraph description, GIF |
| 11.5.2 | Quick start (copy-paste, tested on clean machine) |
| 11.5.3 | "Download prebuilt" link |
| 11.5.4 | Hotkeys table |
| 11.5.5 | Architecture diagram (Mermaid) |
| 11.5.6 | Privacy & consent summary |
| 11.5.7 | Offline verification instructions |
| 11.5.8 | Benchmark summary |
| 11.5.9 | Known limitations |
| 11.5.10 | Tech stack + licenses |
| 11.5.11 | Troubleshooting |

### ✅ Phase 11 Gate
- [ ] Installer works on a clean Windows machine (not the dev machine)
- [ ] Portable zip runs without installation
- [ ] Non-developer completes README steps successfully
- [ ] No SmartScreen blocks (or documented workaround)
- [ ] All deliverables present: installer, portable zip, README, docs

---

## Phase 12 — Demo Freeze, Rehearsal & Submission (95–100% · Hours 23–24)

> **Code freeze.** No new features. Only demo-blocking P0 bugs (Product Lead approves each).

### Step 12.1 — Tag Release
```bash
git tag v1.0-demo
git push origin v1.0-demo
```

### Step 12.2 — Demo Laptop Preparation
| # | Task |
|---|---|
| 12.2.1 | Install from final installer on the **demo laptop** |
| 12.2.2 | Verify model present and benchmark passes |
| 12.2.3 | Seed 2–3 demo sessions (`scripts/seed-demo-data.ts`) |
| 12.2.4 | Set display scale, overlay position (bottom-right) |
| 12.2.5 | Notifications OFF, Focus Assist ON, Best Performance power mode |
| 12.2.6 | Demo partner ready (second device, headset, separate room/hotspot) |
| 12.2.7 | Backup laptop with identical build |
| 12.2.8 | Mobile hotspot ready |
| 12.2.9 | Fallback video loaded |

### Step 12.3 — Rehearse Demo Script (3×)
Follow the full 5-minute demo script from `07-SHOWCASE-AND-RUBRIC.md` §2:
1. Join a real call → press `Ctrl+Alt+R` → consent banner
2. Both speak → labeled transcript appears
3. Turn Wi-Fi OFF → transcript continues → "Bytes sent: 0"
4. Pause/resume → amber indicator
5. Stop → Library → search "pricing" → found
6. Delete session → search → 0 results
7. Wi-Fi back on → closing slide

### Step 12.4 — Record 3-Minute Demo Video
Follow the storyboard from `07-SHOWCASE-AND-RUBRIC.md` §3:
- 1080p, system audio, captions, no music over speech, ≤ 3:00
- Export as `docs/demo.mp4`

### Step 12.5 — Self-Audit Table
Fill in the rubric from `07-SHOWCASE-AND-RUBRIC.md` §5:
| Category | Weight | Self-Score | Evidence |
|---|---|---|---|
| Working product | 30% | /10 | Installer + M1–M8 checklist |
| Product thinking | 20% | /10 | PRD + trade-offs |
| Transcription quality | 15% | /10 | Benchmark table |
| Experience & design | 15% | /10 | Unaided-user test |
| Privacy & trust | 10% | /10 | Indicator + consent + delete |
| Showcase | 10% | /10 | 3 rehearsals + video |

### Step 12.6 — Final Checklist
- [ ] All M1–M8 must-haves pass on demo laptop
- [ ] Benchmark file committed (`docs/benchmark-YYYYMMDD.md`)
- [ ] README lets a stranger run it
- [ ] Privacy note complete (`docs/PRIVACY.md`)
- [ ] Architecture diagram accurate
- [ ] Demo video ≤ 3:00
- [ ] Public repo clean (no secrets, no large files, `.gitignore` correct)
- [ ] 2 successful full rehearsals on demo laptop
- [ ] Backup video recorded
- [ ] Team roles and "all code written during build window" statement in README

### Step 12.7 — Submission
| # | Deliverable | Location |
|---|---|---|
| 1 | Working product | Demo laptop |
| 2 | One-page PRD | `docs/01-PRD.md` |
| 3 | Architecture diagram | `docs/02-ARCHITECTURE.md` §3 + README |
| 4 | 3-minute demo video | `docs/demo.mp4` + hosted link |
| 5 | Public GitHub repo | GitHub URL |
| 6 | Privacy & consent note | `docs/PRIVACY.md` |

### ✅ Phase 12 Gate — SHIP IT 🚀
- [ ] Two successful full rehearsals on the demo laptop, including Wi-Fi off
- [ ] Backup video recorded and ready
- [ ] All deliverables submitted
- [ ] Team confident and ready

---

## Quick Reference: Phase Dependencies

```mermaid
flowchart TD
    P0["Phase 0: Environment Setup"] --> P1["Phase 1: Foundation & Contracts"]
    P1 --> P2["Phase 2: Audio Capture"]
    P1 --> P3["Phase 3: STT Integration"]
    P2 --> P4["Phase 4: First E2E Loop ⭐"]
    P3 --> P4
    P4 --> P5["Phase 5: Live Overlay"]
    P4 --> P6["Phase 6: Library & Search"]
    P4 --> P7["Phase 7: Privacy & Security"]
    P5 --> P9["Phase 9: Polish & Onboarding"]
    P6 --> P9
    P7 --> P8["Phase 8: Rollback & Recovery"]
    P8 --> P10["Phase 10: Testing & Benchmarks"]
    P9 --> P10
    P10 --> P11["Phase 11: Packaging"]
    P11 --> P12["Phase 12: Demo Freeze 🚀"]
```

## Parallel Work Opportunities

| Time Window | Can Work in Parallel |
|---|---|
| Phase 1 | All roles define contracts together (1 hour) |
| Phase 2 + 3 | Platform Engineer (capture) ∥ AI/Speech Engineer (STT/VAD) |
| Phase 5 + 6 + 7 | App Engineer (overlay/library) ∥ Platform Engineer (privacy/security) ∥ AI/Speech (benchmark prep) |
| Phase 8 + 9 | Platform (rollback systems) ∥ App (onboarding/settings) |
| Phase 10 | All roles: testing from their domain |
| Phase 11–12 | All roles: packaging, rehearsal, submission |

---

> **Remember:** Phase 4 is the make-or-break moment. If you have a working end-to-end loop, everything else is incremental improvement. Get to Phase 4 as fast as possible.
