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

## 8. Cross-Cutting Decisions
- **Time base:** one monotonic clock in Main; every frame carries `t0` relative to session start so both channels align in the merged transcript.
- **Config:** `%APPDATA%/Vinxa/settings` via the `settings` table; defaults in `shared/defaults.ts`.
- **Logging:** local file log with rotation, **no transcript text in logs**.
- **Packaging:** `electron-builder` NSIS installer + portable zip; sidecar and model in `extraResources`.
- **Testing:** `scripts/bench.ts` replays WAV fixtures through the real pipeline (see `03`).

## Future Add-Ons
Add-ons register via `src/main/addons/registry.ts` (hooks: `onSessionStart`, `onSegmentFinal`, `onSessionStop`, `onTrayMenu`). Add-on DB tables use `addon_<id>_` prefix. Specs live in `08-ADDONS-AND-STRETCH-GOALS.md`.
