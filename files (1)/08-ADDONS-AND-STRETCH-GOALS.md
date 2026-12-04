# 08-ADDONS-AND-STRETCH-GOALS.md — Stretch Goals and Add-On Registry

**Policy:** Add-ons start only **after the M3 gate** (`06`). They may not break or alter M1–M8 acceptance criteria. Each add-on is isolated behind `src/main/addons/<id>/`, a feature flag in `settings` (`addon.<id>.enabled`), and its own migration file/tables (`addon_<id>_*`).

## 1. Add-On Extension Contract

```ts
// src/main/addons/registry.ts
export interface AddonContext {
  db: Database;                          // better-sqlite3 handle (use own tables)
  settings: { get(k: string): string | undefined; set(k: string, v: string): void };
  bus: { emit(ch: string, payload: unknown): void; on(ch: string, cb: (p: any) => void): void };
  net: { fetch: typeof fetch };          // routes through networkGuard; blocked when offline mode = ON
  log: (msg: string) => void;            // never log transcript text
}
export interface Addon {
  id: string;                            // 'A-01'
  init(ctx: AddonContext): void | Promise<void>;
  onSessionStart?(s: { id: string }): void;
  onSegmentFinal?(seg: Segment): void;
  onSessionStop?(s: { id: string }): void | Promise<void>;
  onTrayMenu?(items: MenuItem[]): MenuItem[];
  dispose(): void;
}
```
Rules: add-ons never import from each other; they never call `fs` on audio/DB paths directly (use ctx); network calls only via `ctx.net`.

## 2. Standard Add-On Template (copy for every new add-on)

```md
### Addon <ID> — <Name>
| Field | Value |
|---|---|
| **Addon ID** | A-XX |
| **Trigger** | What starts it (hotkey / event / schedule / user action / setting) |
| **Files Touched** | Exact paths created/modified (core files listed explicitly and minimized) |
| **Acceptance Criteria** | Numbered, testable, pass/fail checks |
| **Owner / Est. hours** | |
| **Depends on** | Core milestones / other add-ons |
| **Privacy impact** | Does data leave the device? Consent/indicator changes? |
| **Rubric impact** | Which judging categories it improves |
| **Rollback** | How to disable without data loss |
| **Demo block (optional)** | 30-second scene for `07` |
```

## 3. Stretch Goal Blueprints

### Addon A-01 — Verified Fully-Offline Transcription (hardening + provider switch)
> The core already transcribes locally with whisper.cpp (M6). A-01 turns "offline" into a **provable, switchable** guarantee and adds an optional cloud STT provider for comparison.

| Field | Value |
|---|---|
| **Addon ID** | A-01 |
| **Trigger** | Settings → Privacy → "Offline mode" toggle; auto-engaged on `online`/`offline` window events (display only) |
| **Files Touched** | New: `src/main/addons/a01-offline/{index.ts,probe.ts}`, `scripts/verify-offline.ps1`. Modified: `src/main/privacy/networkGuard.ts` (expose counters), `src/renderer/overlay/*` (badge, already specified) |
| **Blueprint** | 1) Counters in `networkGuard` (blocked requests, bytes sent). 2) `probe.ts` attempts a connection to `example.com` on each start: if offline mode is ON it **must** fail; result stored to show "Verified: no egress". 3) `verify-offline.ps1`: `Get-NetTCPConnection -OwningProcess <vinxa pids, whisper pid>` shows no non-loopback remote addresses. 4) Optional `CloudSttEngine implements SttEngine` (user-supplied key), enabled only when offline mode is OFF with per-session consent; never default. |
| **Acceptance Criteria** | 1) With offline mode ON and Wi-Fi ON, `verify-offline.ps1` reports 0 non-loopback connections over a 5-min session. 2) With Wi-Fi OFF, transcripts continue and latency within +10 % of Wi-Fi ON. 3) Toggling offline mode OFF is blocked during a recording (applies next session). 4) Overlay badge reflects real state (test by forcing the guard off). |
| **Privacy impact** | Positive; cloud engine (if built) is opt-in, flagged in overlay |
| **Rubric impact** | Privacy & trust; Working product (demo) |

### Addon A-02 — Meeting Auto-Detect and "Record?" Prompt
| Field | Value |
|---|---|
| **Addon ID** | A-02 |
| **Trigger** | Meeting-likelihood signal while idle |
| **Detection signals (any 2 = prompt)** | (a) known process running: `Zoom.exe`, `ms-teams.exe`/`Teams.exe`, `chrome.exe`/`msedge.exe` with window title matching `Meet -`, `Zoom Meeting`, `Microsoft Teams`; (b) **mic in use by another app**: Windows registry `HKCU\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone\NonPackaged\<app>` → `LastUsedTimeStop == 0` means currently in use; (c) system audio output active (loopback RMS > threshold for 3 s); (d) optional calendar event window (not built) |
| **Files Touched** | New: `src/main/addons/a02-autodetect/{index.ts,signals.ts,registry-win.ts}`. Modified: `src/main/tray.ts` (menu toggle via `onTrayMenu`), `src/shared/ipcChannels.ts` (`addon:a02:prompt`), `src/renderer/overlay` (toast component reuse). Sets `sessions.detected_app` (column exists) |
| **Blueprint** | Poll every 3 s (process list via `tasklist /fo csv` or `ps-list`; registry via `reg query`); debounce: signals stable ≥ 8 s; **never auto-start**: only show non-modal toast "Zoom meeting detected: Record? [Record] [Not now] [Don't ask for Zoom]"; snooze 15 min after dismiss; per-app mute list in settings |
| **Acceptance Criteria** | 1) Prompt appears ≤ 15 s after joining Zoom, Teams and Meet (3/3). 2) No prompt while idle with no meeting (30 min soak, 0 false positives). 3) Clicking **Record** begins a session through the normal consent flow. 4) Prompt never auto-records. 5) CPU overhead < 1 %. |
| **Privacy impact** | Reads process names and window titles locally only; no storage except `detected_app`; documented in privacy note |
| **Rubric impact** | Experience & design; Product thinking |

### Addon A-03 — Encrypted Local Storage (Audio and Transcripts)
| Field | Value |
|---|---|
| **Addon ID** | A-03 |
| **Trigger** | Settings → Privacy → "Encrypt my data" (migrates existing data) |
| **Files Touched** | New: `src/main/addons/a03-encryption/{index.ts,keys.ts,audioCrypt.ts,migrate.ts}`. Modified: `src/main/db/index.ts` (open with key pragma), `src/main/audio/wavWriter.ts` (writer wrapper hook), `src/main/privacy/deletion.ts` (crypto-erase path), `package.json` (swap to `better-sqlite3-multiple-ciphers`) |
| **Blueprint** | **DB:** SQLCipher-compatible build via `better-sqlite3-multiple-ciphers` (`PRAGMA key`), including FTS5 (verify at spike). **Audio:** chunked AES-256-GCM (e.g., 1 MiB chunks, per-chunk nonce counter, per-file random data key); playback decrypts through a streaming reader (seek by chunk). **Keys:** master key generated on first enable, wrapped with Electron `safeStorage` (Windows DPAPI, tied to the OS user); data keys stored in `addon_a03_keys` wrapped by the master key. **Delete = crypto-erase** (drop the per-file key) plus normal deletion (`05` §5.1). Optional passphrase mode (scrypt) for "lock on quit". |
| **Acceptance Criteria** | 1) `strings vinxa.db` and a hex dump of the audio file reveal no plaintext transcript words. 2) FTS5 search works unchanged (< 200 ms @ 100 sessions). 3) Audio playback seeks correctly ± 1 s. 4) Migrating 10 existing sessions loses 0 segments (row count and audio hash of decrypted output equal). 5) Deleting a session removes its key row and file. 6) Recording-latency regression < 5 %. 7) Opening the DB with a wrong key fails safely with a clear UI message. |
| **Privacy impact** | Positive; key loss = data loss (warn in UI) |
| **Rubric impact** | Privacy & trust |

### Addon A-04 — CRM Connector: Attach Decisions/Summary to a CRM Record
| Field | Value |
|---|---|
| **Addon ID** | A-04 |
| **Trigger** | Library → session detail → "Send to CRM…" (manual) · optional prompt on stop |
| **Files Touched** | New: `src/main/addons/a04-crm/{index.ts,summarize.ts,adapters/{hubspot.ts,webhook.ts,mock.ts},outbox.ts}`, migration `a04_001.sql` (`addon_a04_outbox`, `addon_a04_links`). Modified: `src/renderer/library/SessionDetail.tsx` (Actions slot), `sessions.summary` (existing column) |
| **Blueprint** | 1) `summarize.ts`: extracts **Decisions**, **Action items**, **Open questions** from the transcript: v1 rule-based (sentences with `decide|agree|we'll|will|by <date>|owner`), v2 local LLM (`llama.cpp` server + small instruct model; strict JSON output, no network). 2) User reviews/edits the summary in a dialog (nothing is sent without review). 3) `CrmAdapter` interface: `searchRecords(q)`, `attachNote(recordId, {title, body, sessionLink})`. `mock.ts` (local JSON file; used for the demo), `hubspot.ts` (Notes API with a private-app token stored via `safeStorage`), `webhook.ts` (POST JSON to a user URL). 4) `outbox`: queued if offline; user must switch Offline mode OFF (explicit per-send confirmation); retries with backoff. 5) Only the **summary text** leaves the device; never audio, never full transcript unless the user chooses "include transcript". |
| **Payload (webhook)** | `{ "sessionId": "...", "title": "...", "startedAt": "ISO", "durationMs": 0, "decisions": ["..."], "actions": [{"text":"...","owner":"?"}], "recordRef": "crm-id" }` |
| **Acceptance Criteria** | 1) From a finished session, user selects a CRM record, reviews the summary, and a note appears in the (mock or real) CRM within 5 s. 2) With offline mode ON, send is blocked with a clear message and the item is queued, not lost. 3) Token never appears in logs/DB plaintext. 4) Network trace shows only the summary payload to the configured host. 5) Failed send retries 3× and surfaces an error. |
| **Privacy impact** | **Data leaves device** (summary only), per-send consent, offline mode must be off, documented in privacy note |
| **Rubric impact** | Product thinking; Showcase (if demoed with mock CRM) |

## 4. Add-On Registry (append new rows; do not renumber)

| Addon ID | Name | Status | Owner | Flag | Depends on | Accepted on (date) |
|---|---|---|---|---|---|---|
| A-01 | Verified offline transcription | Planned | | `addon.A-01.enabled` | M3 | |
| A-02 | Meeting auto-detect | Planned | | `addon.A-02.enabled` | M3 | |
| A-03 | Encrypted storage | Planned | | `addon.A-03.enabled` | M3 | |
| A-04 | CRM connector | Planned | | `addon.A-04.enabled` | M3, A-01 | |
| A-05 | *(next: drop-in here)* | | | | | |

## 5. Suggested Backlog Ideas (not committed; convert using the template)
- **Remote diarization** (separate remote speakers: pyannote/ONNX embeddings) · **Vocabulary boost** (client names/jargon list) · **PII redaction** on export · **Language auto-detect** · **SRT/VTT export** · **macOS capture** (ScreenCaptureKit helper) · **Per-app audio capture** (WASAPI process loopback API, Win 10 2004+, to exclude music) · **Bookmarks and highlights** · **Local semantic search** (embeddings over segments) · **Calendar link** for auto-titles.

## 6. How to Add a New Add-On (checklist)
1. Copy the template (§2) into §3 with the next `A-XX` ID; fill all fields, including acceptance criteria.
2. Add a row to the registry (§4).
3. Create `src/main/addons/<id>/index.ts` implementing `Addon`; register in `registry.ts` behind the flag.
4. Put schema changes in `src/main/db/migrations/addon_<id>_NNN.sql` using the `addon_<id>_` prefix.
5. If it touches the network, route through `ctx.net` and update `05-PRIVACY-AND-CONSENT.md` (data lifecycle + note).
6. Add a test in `test/e2e/addons/<id>.spec.ts`; core `npm run smoke` must still pass with the flag **on and off**.
7. Update `07` (optional demo block) and `06` (owner/hours) only if the add-on will be demoed.

## Future Add-Ons
Append new add-ons directly under §3 using the template. This file is the **only** place where new features are specified.
