# 05-PRIVACY-AND-CONSENT.md — Privacy, Consent, Data Lifecycle, Deletion

**Owners:** Platform Engineer (storage, deletion, network guard) · App Engineer (indicator, consent UI) · Product Lead (consent copy, the submitted Privacy & Consent Note)
**Rubric: Privacy and trust = 10%** (consent, recording indicator, deletion, data handling).

> **Legal note:** Recording-consent law varies by jurisdiction (one-party vs all-party consent). Vinxa does not give legal advice; it makes informing participants easy and logs that the user was reminded. The user remains responsible for obtaining consent.

## 1. Principles
1. **Local-only by default.** Audio and transcripts never leave the device. No accounts, no telemetry, no analytics, no crash upload.
2. **Never record invisibly.** Recording state is shown in at least three places at all times (tray, overlay header, taskbar badge).
3. **The user can erase everything** in two clicks, permanently.
4. **Collect the minimum.** No video, no screen content, no other-process data.

## 2. Persistent Recording Indicator (requirements)
| ID | Requirement |
|----|-------------|
| P1 | Tray icon turns red with pulse while recording; amber while paused; grey only when **no** audio is being captured |
| P2 | Overlay header shows `● REC hh:mm:ss`; **header cannot be hidden or set to 0 opacity**; if the overlay is closed during recording, a minimal 28 px "REC pill" remains (always-on-top, click to expand) |
| P3 | Windows taskbar overlay icon (`win.setOverlayIcon`) shows a red dot |
| P4 | Indicator is bound to **actual capture state** (streams live), not UI state. Source of truth = `session:state` + `MediaStreamTrack.readyState`; if tracks are live and indicator is off, app force-stops capture (watchdog, 1 s) |
| P5 | Indicator visible in full-screen meeting apps (overlay level `screen-saver`) |
| P6 | Pausing releases both audio streams (the OS mic indicator turns off); resume re-acquires them |
| P7 | Stop and app quit always release devices (verified: Windows mic privacy indicator disappears) |

## 3. Consent Banner / Reminder Flow

**Trigger:** every time recording starts (setting "Consent reminder" default **on**).

1. **Pre-record toast (non-blocking, 8 s, in overlay):**
   *"Tell participants you're recording. [Copy script] [I've informed everyone] [Skip]"*
   - **Copy script** puts a ready line on the clipboard: *"Heads-up: I'm recording and transcribing this call on my laptop for my own notes. The audio stays on my device. Is everyone okay with that?"*
   - Recording starts **immediately** (hotkey latency is not blocked by consent), but the banner stays pinned in the overlay for the first 30 s unless acknowledged.
2. **Log** the choice in `consent_log` (`banner_ack` | `script_copied` | `skipped`) with timestamp. A `skipped` session shows a small "no consent noted" tag in the library (for the user's own awareness).
3. **Mid-call reminder (optional setting):** at 5 min, a one-line overlay hint "Recording in progress", once.
4. **First-run education:** onboarding screen 4 (see `04`) explains laws vary and the user must inform participants.
5. **Join-late helper:** a one-click "Say it in chat" copies a text version for pasting into the meeting chat.

## 4. Local-Only Data Lifecycle

| Stage | Data | Location | Controls |
|---|---|---|---|
| Capture | Raw PCM frames | RAM only (ring buffers) | Zeroed on session end |
| Persist | Stereo WAV | `%APPDATA%/Vinxa/audio/<id>.wav` | Option: "Don't keep audio" (transcript only); default keep |
| Transcribe | Chunks sent to sidecar | `127.0.0.1` only | Sidecar has no outbound access; Windows Firewall rule (optional) denies `whisper-server.exe` outbound |
| Store | Segments, metadata | `vinxa.db` (SQLite, WAL, `secure_delete=ON`) | See encryption add-on A-03 |
| Search | FTS5 index | inside `vinxa.db` | Updated/cleaned by triggers |
| Export | `.md/.txt/.srt` | User-chosen path | User action only |
| Delete | All of the above for a session | | §5 |
| Retention | Auto-delete older than N days | | Setting; default **off**, value 7/30/90 |

### Network Guard (`privacy/networkGuard.ts`)
- **Offline mode ON (default):** `session.webRequest.onBeforeRequest` cancels every request except `file://`, `devtools://` and `http://127.0.0.1:<sidecarPort>`; CSP `connect-src 'self' http://127.0.0.1:*`; auto-updater disabled. Badge "🔒 Offline" in overlay header.
- **Verifiable:** Settings → *Privacy* shows live counters: "Network requests blocked: N · Bytes sent: 0".
- **Demo proof:** Wi-Fi off, `netstat -ano` shows no external connections from Vinxa/whisper PIDs (script in `scripts/verify-offline.ps1`).
- Any feature needing the network (add-on A-04 CRM) is **disabled while offline mode is ON** and must show an explicit per-send confirmation.

## 5. Permanent Deletion Mechanics

### 5.1 Delete one session (`privacy/deletion.ts`)
1. Confirm dialog (outside of recording): shows title, date, duration, "This permanently deletes audio and transcript. Cannot be undone." Type-to-confirm not required.
2. If session is recording → refuse.
3. **Audio:** overwrite file contents with zeros (single pass, same length, `fs.write` then `fsync`), then `unlink`. Also delete any exports registered in `meta_json`.
4. **DB:** `DELETE FROM sessions WHERE id=?` (cascades to `segments`, `consent_log`; triggers purge FTS5 rows). `secure_delete=ON` zero-fills freed pages.
5. `INSERT INTO segments_fts(segments_fts) VALUES('optimize')` and `PRAGMA wal_checkpoint(TRUNCATE)`.
6. If > 20 % free pages: `VACUUM`.
7. Emit `library:changed`; show toast "Session permanently deleted".

### 5.2 Delete all data
Settings → *Delete all data* (type "DELETE" to confirm): stop any session → zero + remove `audio/` → close DB → overwrite then remove `vinxa.db`, `-wal`, `-shm` → remove logs and settings → relaunch into onboarding.

### 5.3 Auto-delete
Daily check at launch: sessions older than N days are deleted through §5.1 (user can see "Last cleanup" in Settings).

### 5.4 Honest limitation (include in the privacy note)
Overwriting on SSDs/with OS-level shadow copies cannot guarantee forensic erasure. Full-disk encryption (BitLocker) plus add-on A-03 (per-file keys; deleting the key = crypto-erase) provides stronger guarantees.

## 6. Security Hardening Checklist

### 6.1 Core Security Controls
- [ ] `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` on all renderers
- [ ] Strict CSP on all windows; no remote content, scripts, or fonts
- [ ] No transcript text in logs or OS notifications
- [ ] Sidecar binds to loopback on a random port, with a per-run auth token header
- [ ] Models and binaries pinned, with SHA-256 verified at fetch (`scripts/fetch-models.ps1`)
- [ ] DB/audio folder created with user-only ACL (`icacls` on Windows)
- [ ] Dependency list reviewed; no analytics SDKs; `npm audit` clean

### 6.2 Multi-Layer Security Model

#### Layer A — Input Validation and Sanitization
| Threat | Control | Implementation |
|---|---|---|
| IPC payload injection | Schema validation | Every IPC handler validates payloads against Zod schemas; rejects unknown fields; logs violations |
| SQL injection via search | Parameterized queries | All SQLite queries use `?` bind parameters; FTS5 `MATCH` input sanitized (strip `OR`, `AND`, `NOT` operators unless intentional) |
| Path traversal (audio file access) | Path canonicalization | `deletion.ts` and `wavWriter.ts` resolve paths with `path.resolve()` and verify they start with `%APPDATA%/Vinxa/audio/`; reject `..` components |
| XSS in transcript overlay | DOM sanitization | Transcript text inserted via `textContent` (never `innerHTML`); CSP blocks inline scripts; overlay uses a strict template with no dynamic HTML |
| Unicode/homoglyph attacks in search | Normalization | Search input normalized (NFKC) before FTS5 `MATCH`; display text sanitized |

#### Layer B — Authentication and Authorization (Local)
| Control | Detail |
|---|---|
| Sidecar auth token | 256-bit cryptographically random token generated per app launch via `crypto.randomBytes(32)`; passed to sidecar via env var; validated on every HTTP request; rotated on sidecar restart |
| IPC sender verification | `ipcMain.handle` checks `event.sender.id` against a whitelist of known `webContents` IDs registered at window creation; unknown senders rejected and logged |
| Settings write protection | Critical settings (`offline_mode`, `consent_reminder`, `auto_delete_days`) require a confirmation dialog before change; changes logged to `consent_log` with timestamp |
| Sensitive value storage | API keys (add-on A-04), encryption master key (A-03) stored via Electron `safeStorage` (DPAPI on Windows); never written to `settings` table or logs in plaintext |

#### Layer C — Integrity Verification
| Asset | Verification Method | When |
|---|---|---|
| `whisper-server.exe` | SHA-256 hash checked against `resources/bin/VERSION` | Every app startup before spawning sidecar |
| Model files (`*.bin`) | SHA-256 hash checked against `scripts/fetch-models.ps1` manifest | First load after download; cached result until file `mtime` changes |
| SQLite database | `PRAGMA integrity_check` | On app startup; on crash recovery; result logged |
| WAV files | Header validation (RIFF magic, channel count, sample rate) | On session recovery; on library playback |
| Installed app files | NSIS installer verifies checksums during installation | Installation time |

#### Layer D — Audit Logging
| Event | Logged To | Contains |
|---|---|---|
| Recording start/stop/pause/resume | `consent_log` + local log file | Session ID, timestamp, trigger method (hotkey/tray/auto) |
| Consent action (ack/skip/copy) | `consent_log` table | Session ID, timestamp, method |
| Session deletion | Local log file | Session ID, timestamp, deletion type (single/all/auto) |
| Settings change | Local log file | Key changed, old value hash, new value hash (never plaintext for sensitive values) |
| Security violation (blocked request, invalid IPC, auth failure) | Local log file | Source, target, timestamp, violation type |
| Sidecar lifecycle (start, crash, restart) | Local log file | PID, port, restart count, exit code |
| Network guard blocks | Counter in memory + periodic log | Count of blocked requests per 5-min window |

**Audit log rules:** max 5 files × 10 MB with rotation; user-only ACL; **never** contains transcript text, audio data, or search queries; retained for 30 days then auto-purged; accessible via Settings → Privacy → "View security log".

#### Layer E — Error Handling and Fail-Safe Defaults
| Principle | Implementation |
|---|---|
| Fail closed | If `networkGuard` initialization fails → block all network (deny-by-default); if sidecar auth setup fails → refuse to spawn sidecar |
| No silent failures | Every caught exception in security-critical code (deletion, encryption, network guard) shows a user-visible toast with the error category (never stack traces) |
| Secure defaults | Offline mode: ON; consent reminder: ON; auto-delete: OFF (user opts in); `sandbox: true`; `nodeIntegration: false` |
| Graceful degradation | If `safeStorage` unavailable → refuse to store sensitive keys; show "Secure storage unavailable" warning; add-ons requiring keys are disabled |

### 6.3 Data Rollback and Recovery Procedures

#### Accidental Deletion Recovery
| Scenario | Recovery Mechanism |
|---|---|
| User deletes a session accidentally | **Soft-delete window (30 s):** after clicking "Delete", session is marked `deleted_at=<timestamp>` but not physically erased for 30 s; "Undo" toast allows instant recovery; after 30 s, permanent deletion (zero-fill + unlink + DB purge) proceeds automatically |
| "Delete all data" triggered accidentally | Type-to-confirm ("DELETE") required; 10 s countdown with cancel button before execution begins; once started, irreversible |
| Auto-delete removes a wanted session | Sessions approaching auto-delete threshold (< 24 hours remaining) show a warning badge in Library; user can "pin" sessions to exempt them from auto-delete; pinned sessions stored in `sessions.meta_json` |

#### Database Recovery
| Scenario | Recovery Steps |
|---|---|
| DB corruption detected (`PRAGMA integrity_check` fails) | 1. Log the corruption details. 2. Attempt `PRAGMA integrity_check` on the WAL file. 3. If WAL is clean, rebuild from WAL. 4. If both corrupt, restore from latest backup (`vinxa.db.backup-*`). 5. Re-index FTS5 from recovered `segments`. 6. Show "Database recovered from backup" toast with details of any lost sessions |
| WAL file corruption | Force WAL checkpoint (`PRAGMA wal_checkpoint(TRUNCATE)`); if checkpoint fails, copy DB without WAL; some recent data may be lost; log which sessions affected |
| FTS5 index desync | `INSERT INTO segments_fts(segments_fts) VALUES('rebuild')` to regenerate the full-text index from the `segments` content table; transparent to user; logged |
| Migration failure | Transaction rollback (automatic); backup DB restored; migration marked as failed in `schema_migrations`; app continues on previous schema version; user notified via Settings → Advanced |

#### Configuration Recovery
| Scenario | Recovery Steps |
|---|---|
| Corrupted settings | Settings validated against `shared/defaults.ts` schema on every read; invalid values replaced with defaults; toast "Some settings were reset to defaults" |
| Hotkey conflicts after OS update | On startup, test all registered hotkeys; conflicts detected → fall back to defaults for conflicting keys; show notification with new bindings |
| Display/window state corrupted | Window bounds validated against current display geometry; out-of-bounds windows re-homed to primary display center |

## 7. Submission Artifact: Privacy and Consent Note (copy into `docs/PRIVACY.md` and README)
Must answer, in plain language:
1. **How do people know they're being recorded?** Persistent indicator + consent script + reminder at every start.
2. **Where does data go?** Only to local disk; nothing is uploaded (offline mode proof).
3. **Who can access it?** Only the OS user (folder ACL; optional encryption).
4. **How is a recording deleted?** Per session or all data; overwrite + unlink + DB purge + vacuum; auto-delete option.
5. **What is not guaranteed?** Participants' legal consent; SSD/shadow-copy erasure.

## 8. Acceptance Criteria
- [ ] Indicator visible in tray, overlay and taskbar in every recording state, including full-screen Teams.
- [ ] Start-recording shows the consent banner and logs the action 100% of the time (unit test).
- [ ] With Wi-Fi disabled and offline mode on: zero outbound connections during a 10-minute call.
- [ ] After delete: file gone, `SELECT` returns 0 rows for that session in `sessions`, `segments`, `segments_fts MATCH` for a unique word.
- [ ] Device released on stop (Windows mic indicator off within 2 s).
- [ ] IPC payload validation rejects malformed payloads on all channels (fuzz test with 100 random payloads).
- [ ] Sidecar refuses requests without valid auth token (test: 401 response within 100 ms).
- [ ] `PRAGMA integrity_check` passes after every 60-minute recording session.
- [ ] Soft-delete undo works within 30 s window; session fully restored (segments, audio, FTS5 index).
- [ ] DB migration rollback (`_down.sql`) successfully reverts each migration without data loss (tested on seeded DB).
- [ ] Settings undo toast reverts the previous change within 60 s.
- [ ] Crashed session recovery restores WAV + marks session `recovered=1` on next boot.
- [ ] Security audit log contains entries for all recording lifecycle events, setting changes, and security violations.
- [ ] `%APPDATA%/Vinxa/` folder ACL restricts access to current OS user only (verified with `icacls`).

## Future Add-Ons
Per-file encryption (A-03), consent-announcement audio cue (tone/TTS played into the meeting is out-of-scope; see `08` for ideas), data-processing export report, redaction (PII masking). Specs in `08-ADDONS-AND-STRETCH-GOALS.md`.
