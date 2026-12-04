# 02-ARCHITECTURE.md — Technical Architecture

## 1. Shell Decision: **Electron (primary)**; Tauri is the documented alternative

| Criterion (hackathon, Windows) | Electron | Tauri |
|---|---|---|
| System loopback capture with zero native code | **Yes**: Chromium `getDisplayMedia` with `audio: 'loopback'` via `session.setDisplayMediaRequestHandler` (Electron ≥ 31, Windows) | Needs Rust `cpal`/WASAPI code |
| Mic capture | `getUserMedia` | Rust `cpal` |
| Always-on-top overlay, tray, global shortcuts | Built-in APIs, all in JS | Built-in, plus Rust glue |
| SQLite + FTS5 | `better-sqlite3` (prebuilt binaries; FTS5 compiled in) | `rusqlite` (bundled) |
| whisper.cpp | Sidecar process (`whisper-server.exe`, prebuilt) | Sidecar or `whisper-rs` (needs CMake/LLVM toolchain; slow builds) |
| Team skill fit | JS/TS, one language for all 4 roles | Rust learning curve + long compiles |
| Bundle size | ~150 MB (irrelevant for demo) | ~10 MB |

**Justification:** Electron removes the riskiest native work (WASAPI) from the critical path, keeps everyone in TypeScript, and has the fastest edit-run loop. Transcription runs in a separate sidecar process so Electron's size/perf is not on the critical path. **Fallback (Risk R1 in `06`):** if Chromium loopback misbehaves on the demo machine, swap `CaptureSource` for a native sidecar (`vinxa-capture.exe`, C#/NAudio `WasapiLoopbackCapture` or Rust `cpal`) that streams PCM over stdout/named pipe. The `AudioSource` interface below makes this a drop-in swap.

## 2. Process Model and IPC Boundaries

| Process | Runs | Trust / Privileges | Owns |
|---|---|---|---|
| **Main** (Node) | App lifecycle, tray, global shortcuts, windows, SQLite, file I/O, sidecar supervisor, session state machine | Full Node. Only process touching disk/DB | State, persistence, hotkeys |
| **Capture renderer** (hidden `BrowserWindow`, `nodeIntegration:false`, preload only) | `getDisplayMedia` loopback + `getUserMedia` mic, `AudioWorklet` → 16 kHz mono PCM16 frames | No fs, no network | Audio acquisition |
| **Overlay renderer** | Floating transcript UI | No fs, no network | Live view |
| **Library renderer** | Session list, search, playback, delete | No fs, no network | History UI |
| **STT sidecar** (`whisper-server.exe`, bound to `127.0.0.1:<random port>`) | whisper.cpp inference | No outbound network | Transcription |

**Rules:** `contextIsolation: true`; renderers talk to Main only through a typed `preload` bridge (`window.vinxa.*`); no `remote`; strict CSP; in **offline mode**, Main installs `session.webRequest.onBeforeRequest` blocking every non-`127.0.0.1`/`file://` URL.

### IPC Channels (contract: change here first, then code)
| Channel | Direction | Payload | Notes |
|---|---|---|---|
| `audio:frame` | Capture → Main (MessagePort, transferable) | `{ ch: 'mic'\|'sys', t0: number, pcm: Int16Array }` | 20 ms frames; MessagePort to avoid IPC JSON overhead |
| `session:start` / `pause` / `resume` / `stop` | UI/Hotkey → Main | `{ sessionId? }` | Main is the single state machine |
| `session:state` | Main → all renderers | `{ state: 'idle'\|'recording'\|'paused'\|'stopping', sessionId, elapsedMs, offline }` | Drives indicator |
| `transcript:partial` | Main → Overlay | `{ ch, text, tStart }` | Replaceable hypothesis |
| `transcript:final` | Main → Overlay, Library | `Segment` | Persisted before emit |
| `library:list` / `library:search` / `library:get` | Library → Main | `{ q?, limit, offset }` | Search = FTS5 |
| `library:delete` | Library → Main | `{ sessionId }` | See `05` |
| `settings:get` / `settings:set` | any → Main | key/value | Validated schema |
| `consent:ack` | UI → Main | `{ sessionId, method }` | Logged |
| `addon:*` | reserved namespace | – | See `08` |

## 3. Data-Flow Diagram (audio capture → saved notes; shows where data lives)

```mermaid
flowchart LR
  subgraph OS["Windows OS"]
    SPK["Default render device (remote voices)"]
    MIC["Default capture device (your voice)"]
  end
  subgraph CAP["Capture renderer (no fs / no net)"]
    LB["getDisplayMedia loopback"]
    MC["getUserMedia mic"]
    WK["AudioWorklet: resample 16 kHz mono PCM16"]
  end
  subgraph MAIN["Main process (Node)"]
    SM["Session state machine + hotkeys + tray"]
    VAD["VAD + chunker (per channel)"]
    Q["STT job queue (priority: partial < final)"]
    MRG["Merger: order by time, label You/Remote, echo dedupe"]
    DB[("SQLite + FTS5")]
    WAV["WAV writer (stereo: L=You, R=Remote)"]
  end
  subgraph STT["STT sidecar (127.0.0.1 only)"]
    WH["whisper.cpp server (ggml model)"]
  end
  subgraph UI["Renderers"]
    OV["Floating overlay"]
    LIB["Library + search"]
  end
  subgraph DISK["Local disk: %APPDATA%/Vinxa"]
    F1[("vinxa.db")]
    F2[("audio/session-id.wav")]
    F3[("models/*.bin")]
  end
  SPK --> LB --> WK
  MIC --> MC --> WK
  WK -- "MessagePort frames" --> VAD
  VAD --> WAV --> F2
  VAD --> Q --> WH --> MRG
  MRG --> DB --> F1
  MRG -- "partial/final" --> OV
  DB --> LIB
  WH -. loads .-> F3
  SM --- VAD
  NET["Internet (blocked in offline mode)"] -. "no audio, no text sent" .- MAIN
```

**Where data is stored:** audio → `%APPDATA%/Vinxa/audio/<sessionId>.wav`; transcripts + metadata → `%APPDATA%/Vinxa/vinxa.db`; models → `%APPDATA%/Vinxa/models/`. Nothing else. No telemetry.

## 4. Session State Machine
`idle → recording ⇄ paused → stopping → idle`. Illegal transitions are ignored and logged. `recording` entry: create DB row, open WAV, start capture, show indicator **before** first audio frame is accepted. `stopping`: flush VAD, drain STT queue (max 10 s), finalize WAV header, write `ended_at`, emit `session:state`.
Crash recovery: on boot, any session with `ended_at IS NULL` is marked `recovered=1`; WAV header repaired from file length.

## 5. Core Interfaces (TypeScript)
```ts
interface AudioSource { start(): Promise<void>; stop(): Promise<void>; onFrame(cb: (f: {ch:'mic'|'sys', t0:number, pcm:Int16Array}) => void): void; }
interface SttEngine { transcribe(req: {pcm: Int16Array, lang?: string, prompt?: string, partial: boolean}): Promise<{text: string, segments: {t0:number,t1:number,text:string}[]}>; }
interface Segment { id: number; sessionId: string; speaker: 'you'|'remote'; tStartMs: number; tEndMs: number; text: string; confidence?: number; }
interface Addon { id: string; init(ctx: AddonContext): void | Promise<void>; dispose(): void; }   // see 08
```

## 6. Repository Folder Structure
```
vinxa-desktop/
├─ README.md
├─ docs/                      # the 8 spec files + PRD one-pager + diagrams
│  ├─ 01-PRD.md … 08-ADDONS-AND-STRETCH-GOALS.md
├─ package.json  tsconfig.json  electron-builder.yml
├─ resources/
│  ├─ bin/whisper-server.exe  # prebuilt, pinned version (record version in bin/VERSION)
│  ├─ models/                 # ggml-base.en-q5_1.bin (+ tiny.en); gitignored, fetched by script
│  └─ icons/ (tray-idle.ico, tray-rec.ico, tray-paused.ico)
├─ scripts/ fetch-models.ps1  bench.ts  seed-demo-data.ts
├─ src/
│  ├─ main/
│  │  ├─ index.ts  tray.ts  hotkeys.ts  windows.ts
│  │  ├─ session/ stateMachine.ts  recorder.ts  recovery.ts
│  │  ├─ audio/   wavWriter.ts  vad.ts  chunker.ts
│  │  ├─ stt/     sidecar.ts  queue.ts  merger.ts  echoDedupe.ts
│  │  ├─ db/      index.ts  migrations/001_init.sql  repo.ts
│  │  ├─ privacy/ consent.ts  deletion.ts  networkGuard.ts
│  │  ├─ addons/  registry.ts           # extension hook (see 08)
│  │  └─ ipc.ts
│  ├─ preload/ bridge.ts
│  ├─ renderer/
│  │  ├─ capture/ index.html  capture.ts  worklet.ts
│  │  ├─ overlay/ …
│  │  ├─ library/ …
│  │  └─ onboarding/ …
│  └─ shared/ types.ts  ipcChannels.ts
└─ test/ fixtures/ (sample multi-speaker wavs)  e2e/
```

## 7. SQLite Schema (`migrations/001_init.sql`)
```sql
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON;

CREATE TABLE sessions (
  id            TEXT PRIMARY KEY,              -- uuid
  title         TEXT,
  started_at    INTEGER NOT NULL,              -- epoch ms
  ended_at      INTEGER,
  duration_ms   INTEGER,
  audio_path    TEXT,
  model         TEXT,                          -- e.g. base.en-q5_1
  offline       INTEGER NOT NULL DEFAULT 1,
  detected_app  TEXT,                          -- optional, add-on A-02
  recovered     INTEGER NOT NULL DEFAULT 0,
  summary       TEXT,                          -- optional
  meta_json     TEXT                           -- extension bag for add-ons
);

CREATE TABLE segments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id  TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  speaker     TEXT NOT NULL CHECK (speaker IN ('you','remote')),
  t_start_ms  INTEGER NOT NULL,
  t_end_ms    INTEGER NOT NULL,
  text        TEXT NOT NULL,
  confidence  REAL
);
CREATE INDEX idx_segments_session_time ON segments(session_id, t_start_ms);

CREATE VIRTUAL TABLE segments_fts USING fts5(
  text, content='segments', content_rowid='id', tokenize='porter unicode61'
);
CREATE TRIGGER seg_ai AFTER INSERT ON segments BEGIN
  INSERT INTO segments_fts(rowid, text) VALUES (new.id, new.text); END;
CREATE TRIGGER seg_ad AFTER DELETE ON segments BEGIN
  INSERT INTO segments_fts(segments_fts, rowid, text) VALUES('delete', old.id, old.text); END;
CREATE TRIGGER seg_au AFTER UPDATE ON segments BEGIN
  INSERT INTO segments_fts(segments_fts, rowid, text) VALUES('delete', old.id, old.text);
  INSERT INTO segments_fts(rowid, text) VALUES (new.id, new.text); END;

CREATE TABLE consent_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  at INTEGER NOT NULL, method TEXT NOT NULL      -- 'banner_ack'|'script_copied'|'skipped'
);

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
```
**Search query:** `SELECT s.session_id, s.t_start_ms, snippet(segments_fts,0,'<mark>','</mark>','…',12) FROM segments_fts JOIN segments s ON s.id=segments_fts.rowid WHERE segments_fts MATCH ? ORDER BY rank LIMIT 50;`
**Migrations:** numbered files, applied in order at boot; add-ons add their own tables prefixed `addon_<id>_` in their own migration files and never alter core tables except `sessions.meta_json`.

## 8. Security Architecture — Defence-in-Depth Layers

### Layer 0 — Process Isolation and Sandboxing
| Control | Implementation | Verified by |
|---|---|---|
| Renderer sandbox | `sandbox: true` on every `BrowserWindow`; renderers cannot spawn processes, access `fs`, or open sockets | Electron security audit checklist at M3 |
| Context isolation | `contextIsolation: true`, `nodeIntegration: false` on all renderers; preload exposes only the typed `window.vinxa.*` bridge | Static analysis + runtime test: `typeof require === 'undefined'` in renderer console |
| Least privilege | Capture renderer: no `fs`, no `net`; Overlay/Library: no `fs`, no `net`; Main: full Node but constrained by design; STT sidecar: loopback-only binding | Process audit in `scripts/verify-security.ps1` |
| No `remote` module | `enableRemoteModule: false` (default in modern Electron); no `@electron/remote` dependency | `package.json` grep + CSP |

### Layer 1 — Content Security Policy (CSP)
All renderers enforce a strict CSP via `session.webRequest.onHeadersReceived`:
```
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline';
connect-src 'self' http://127.0.0.1:*;
img-src 'self' data:;
font-src 'self';
media-src 'self' blob:;
object-src 'none';
base-uri 'none';
form-action 'none';
frame-ancestors 'none';
```
- No remote scripts, stylesheets, or fonts loaded at runtime.
- `connect-src` limited to loopback for the STT sidecar; blocked entirely when offline mode is ON.
- CSP violations logged to Main via `report-uri` (local handler, no network).

### Layer 2 — IPC Security
| Threat | Mitigation |
|---|---|
| Rogue renderer sending privileged IPC | Channel allowlist in `ipc.ts`; each `ipcMain.handle` validates sender `webContents.id` against registered windows |
| Payload injection | Every IPC payload validated against a Zod/TypeScript schema before processing; unknown fields stripped |
| Prototype pollution | `Object.freeze` on all IPC payloads crossing the preload boundary; no `JSON.parse` of untrusted strings without schema validation |
| Replay attacks on `session:start` | Session state machine rejects duplicate transitions; idempotency tokens on critical operations |

### Layer 3 — Sidecar Security (whisper-server.exe)
| Control | Detail |
|---|---|
| Loopback binding | Sidecar binds to `127.0.0.1:<random-port>` (never `0.0.0.0`); port randomized per launch |
| Auth token | Main generates a 256-bit random token at each app start; passes it via environment variable `VINXA_STT_TOKEN`; every HTTP request to the sidecar carries `Authorization: Bearer <token>`; sidecar rejects requests without the correct token |
| No outbound network | Windows Firewall rule (created at install, optional): deny `whisper-server.exe` all outbound; verified by `verify-offline.ps1` |
| Binary integrity | `resources/bin/VERSION` records exact version + SHA-256 hash; `scripts/fetch-models.ps1` verifies hashes at download; Main verifies binary hash at startup before spawning |
| Crash containment | Sidecar supervised by Main; max 3 restarts per session; each restart generates a new auth token; no transcript data passed back through exit codes or stderr |

### Layer 4 — Data-at-Rest Security
| Data | Protection | Upgrade path |
|---|---|---|
| SQLite DB (`vinxa.db`) | `PRAGMA secure_delete=ON` (zero-fills freed pages); WAL mode for consistency; user-only ACL on `%APPDATA%/Vinxa/` folder | Add-on A-03: SQLCipher encryption with DPAPI-wrapped keys |
| Audio files (`.wav`) | User-only ACL; overwrite-before-delete (single-pass zero-fill + `fsync` + `unlink`) | Add-on A-03: AES-256-GCM chunked encryption |
| Logs | No transcript text in logs; log rotation (max 5 × 10 MB); user-only ACL | — |
| Settings | Sensitive values (API keys for add-ons) stored via Electron `safeStorage` (DPAPI on Windows) | — |
| Models (`.bin`) | Read-only after download; SHA-256 verified | — |

### Layer 5 — Network Security
| Control | Detail |
|---|---|
| Offline mode (default ON) | `networkGuard.ts` blocks all outbound via `session.webRequest.onBeforeRequest`; only `file://`, `devtools://`, `http://127.0.0.1:<sidecarPort>` allowed |
| Live counters | Blocked-request counter and bytes-sent counter exposed in Settings → Privacy; must read `0` bytes sent during offline mode |
| Auto-updater | Disabled when offline mode is ON; when enabled, checks only `https://releases.vinxa.app` with certificate pinning |
| DNS leak prevention | In offline mode, DNS queries are also blocked (Chromium net stack respects `webRequest` for DNS prefetch); verified with `netstat` |

### Layer 6 — Supply Chain and Build Security
| Control | Detail |
|---|---|
| Dependency audit | `npm audit` in CI; no analytics SDKs, no telemetry packages; Dependabot / Socket.dev alerts enabled |
| Lockfile integrity | `npm ci` only (never `npm install` in CI); lockfile committed and reviewed |
| Sidecar pinning | Pre-built `whisper-server.exe` pinned to exact version with SHA-256 in `resources/bin/VERSION` |
| Model pinning | Model files pinned with SHA-256 checksums in `scripts/fetch-models.ps1`; verified before first use |
| Electron version | Pinned in `package.json`; updated only with security patches; no beta/canary |
| Code signing | NSIS installer and `whisper-server.exe` signed with a code-signing certificate (avoids SmartScreen blocks); hash published in release notes |

### Layer 7 — Runtime Monitoring and Watchdogs
| Watchdog | Behaviour |
|---|---|
| Indicator watchdog | If `MediaStreamTrack.readyState === 'live'` but indicator is off → force-stop capture within 1 s (P4 in `05`) |
| Sidecar health check | `GET /` every 5 s; 3 consecutive failures → restart sidecar; after 3 restarts → show error, disable STT, keep recording audio |
| Memory watchdog | If Main process RSS > 1.5 GB or sidecar > 2 GB → log warning; if > 2.5 GB → graceful session stop to prevent data loss |
| Disk space watchdog | If `%APPDATA%/Vinxa` volume < 500 MB free → pause recording, show toast "Low disk space", flush current data |
| Session timeout | Configurable max recording duration (default 4 hours); at limit → auto-stop with toast; prevents runaway recordings |

---

## 9. Rollback and Recovery Architecture

### 9.1 Application-Level Rollback

#### Session State Rollback
The session state machine (`idle → recording ⇄ paused → stopping → idle`) supports safe rollback at every transition:

| Scenario | Rollback Behaviour |
|---|---|
| Recording fails to start (capture error) | State reverts to `idle`; partial DB row deleted; WAV file (if created) removed; toast "Recording failed: <reason>" |
| Sidecar crash mid-session | Recording continues (audio saved); STT queue paused; sidecar restarted (max 3×); pending jobs replayed from the WAV after recovery; segments marked `recovered=1` |
| App crash mid-recording | On next boot: sessions with `ended_at IS NULL` detected; WAV header repaired from file length; session marked `recovered=1`; user prompted "A previous session was recovered — review in Library" |
| Forced OS shutdown / BSOD | Same as app crash; WAV is incrementally written so data up to the last flush (~1 s) is recoverable |
| User cancels recording (< 5 s) | Confirm "Discard this short recording?" → delete session row + WAV; no library entry created |

#### Database Migration Rollback
```
src/main/db/migrations/
├── 001_init.sql          -- forward migration
├── 001_init_down.sql     -- rollback migration
├── 002_add_bookmarks.sql
├── 002_add_bookmarks_down.sql
└── ...
```

| Control | Detail |
|---|---|
| Versioned migrations | Each migration has a `_down.sql` counterpart; `schema_migrations` table tracks applied versions |
| Pre-migration backup | Before applying any migration, Main copies `vinxa.db` to `vinxa.db.backup-<version>-<timestamp>`; backup retained until the next successful migration |
| Rollback command | `npm run db:rollback` or Settings → Advanced → "Rollback last migration"; executes the `_down.sql` for the latest version and decrements `schema_migrations` |
| Atomic migrations | Each migration runs inside a `BEGIN IMMEDIATE … COMMIT` transaction; failure → automatic `ROLLBACK`; backup restored if the DB is corrupted |
| Add-on migration isolation | Add-on migrations (`addon_<id>_NNN.sql`) have their own `_down.sql` files; disabling an add-on runs its rollback migrations in reverse order without touching core tables |

#### Configuration Rollback
| Control | Detail |
|---|---|
| Settings snapshot | Before any bulk settings change (e.g., import, reset), current settings exported to `settings-backup-<timestamp>.json` in `%APPDATA%/Vinxa/backups/` |
| Individual setting undo | `settings` table stores `previous_value` column; "Undo" available for 60 s after any change via toast action |
| Factory reset | Settings → "Reset to defaults" restores `shared/defaults.ts` values; backup created first; does NOT delete sessions/audio |

### 9.2 Sidecar Rollback

| Scenario | Recovery |
|---|---|
| Sidecar process crash | Supervisor restarts within 2 s; new auth token generated; pending STT queue replayed; max 3 restarts per session |
| Sidecar version mismatch | On startup, Main checks sidecar version against `resources/bin/VERSION`; mismatch → refuse to start; prompt user to run `npm run fetch-sidecar` or reinstall |
| Model file corrupted | SHA-256 check at load; failure → fall back to next smaller model (e.g., `base.en` → `tiny.en`); toast "Model corrupted — using fallback"; re-download option in Settings |
| Model upgrade regression | Benchmark results stored per model in `settings`; if a new model's RTF exceeds threshold, auto-revert to the previous model and log the reason |

### 9.3 Audio Pipeline Rollback

| Scenario | Recovery |
|---|---|
| Capture device lost mid-recording | `ondevicechange` fires → attempt to re-acquire within 1 s; insert `[audio device changed]` marker; if re-acquisition fails 3× → pause recording, show toast, keep existing data |
| WAV file corruption | On recovery boot, WAV header repaired from file length; if PCM data is truncated, file is kept as-is (partial audio better than none); `recovered=1` flag set |
| Sample rate mismatch detected | AudioWorklet validates output format every 100 frames; mismatch → rebuild AudioContext with correct rate; insert marker segment; no data loss (buffered frames replayed) |

### 9.4 UI State Rollback

| Scenario | Recovery |
|---|---|
| Overlay position off-screen (monitor unplugged) | On display change, re-home overlay to nearest visible display; persist new position |
| Library filter/sort state lost | Persisted in `sessionStorage`; restored on window reopen; "Reset filters" button clears to defaults |
| Onboarding interrupted | Progress tracked in `settings`; resume from last completed step on next launch |
| Theme/font change breaks readability | 5 s undo toast; "Reset appearance" in Settings; Ctrl+0 resets to defaults |

### 9.5 Deployment Rollback

| Control | Detail |
|---|---|
| Installer versioning | NSIS installer writes version to registry `HKCU\Software\Vinxa\Version`; previous version stored in `PreviousVersion` |
| Side-by-side portable | Portable zip can run alongside installed version; different `%APPDATA%` paths configurable via `--data-dir` CLI flag |
| Auto-update rollback | If the app crashes 3× within 60 s after an update, auto-revert to the previous version from `%APPDATA%/Vinxa/backups/app-<prev-version>/` |
| Database compatibility | Forward migrations only run on the matching app version; downgrading the app triggers rollback migrations automatically if the DB version is ahead |

---

## 10. Cross-Cutting Decisions
- **Time base:** one monotonic clock in Main; every frame carries `t0` relative to session start so both channels align in the merged transcript.
- **Config:** `%APPDATA%/Vinxa/settings` via the `settings` table; defaults in `shared/defaults.ts`.
- **Logging:** local file log with rotation, **no transcript text in logs**.
- **Packaging:** `electron-builder` NSIS installer + portable zip; sidecar and model in `extraResources`.
- **Testing:** `scripts/bench.ts` replays WAV fixtures through the real pipeline (see `03`).

## Future Add-Ons
Add-ons register via `src/main/addons/registry.ts` (hooks: `onSessionStart`, `onSegmentFinal`, `onSessionStop`, `onTrayMenu`). Add-on DB tables use `addon_<id>_` prefix. Specs live in `08-ADDONS-AND-STRETCH-GOALS.md`.
