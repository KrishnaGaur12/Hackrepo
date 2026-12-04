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
- [ ] `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` on all renderers
- [ ] Strict CSP; no remote content or remote fonts
- [ ] No transcript text in logs or OS notifications
- [ ] Sidecar binds to loopback on a random port, with a per-run auth token header
- [ ] Models and binaries pinned, with SHA-256 verified at fetch (`scripts/fetch-models.ps1`)
- [ ] DB/audio folder created with user-only ACL
- [ ] Dependency list reviewed; no analytics SDKs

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

## Future Add-Ons
Per-file encryption (A-03), consent-announcement audio cue (tone/TTS played into the meeting is out-of-scope; see `08` for ideas), data-processing export report, redaction (PII masking). Specs in `08-ADDONS-AND-STRETCH-GOALS.md`.
