# Vinxa Desktop — Privacy & Consent Note

1. **How do people know they're being recorded?**
   - Vinxa shows a persistent recording indicator in three places: the system tray icon (pulsing red dot while recording, amber while paused), the always-on-top overlay header (`● REC hh:mm:ss` or minimal 28 px REC pill), and the Windows taskbar.
   - Every recording start displays a non-blocking consent reminder with a one-click **Copy script** button and logs the user's acknowledgement locally in `consent_log`.

2. **Where does data go?**
   - Audio (`%APPDATA%/Vinxa/audio/<sessionId>.wav`) and transcripts/metadata (`%APPDATA%/Vinxa/vinxa.db`) stay strictly on your local disk.
   - **Offline Mode** is ON by default: outbound network requests are blocked by `NetworkGuard` (`Bytes sent: 0`), and `faster-whisper` runs 100% locally. Verify anytime with `scripts/verify-offline.ps1`.

3. **Who can access it?**
   - Only your Windows OS user account. No accounts, no cloud sync, no telemetry, and no transcript text in log files.

4. **How is a recording deleted?**
   - Deleting a session overwrites its WAV file with zeros (`fsync` + `unlink`), removes the database row (cascading to `segments`, `consent_log`, and FTS5 index), optimizes `segments_fts`, checkpoints the WAL, and runs `VACUUM` when >20% pages are free.
   - **Delete ALL Data** in Privacy & Consent permanently erases all audio, DB files, and logs. Auto-delete after 7/30/90 days is also configurable.

5. **What is not guaranteed?**
   - Recording-consent laws vary by jurisdiction (one-party vs. all-party consent); obtaining legal consent remains the user's responsibility.
   - Overwriting files on SSDs or with OS-level Volume Shadow Copies cannot guarantee forensic erasure; full-disk encryption (e.g., BitLocker) is recommended for maximum protection.
