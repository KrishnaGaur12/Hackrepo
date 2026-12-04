# 06-TEAM-AND-BUILD-PLAN.md — Roles, Parallel Tasks, Milestones, Risks

**Rule:** If it does not run live, it does not count. Every milestone ends with a **runnable build on the demo laptop**, not a slide.
**Timing:** the event length is not fixed here. Milestones use **% of build window**; the example column assumes a 24-hour window: scale to yours.

## 1. Roles and Ownership

| Role | Owns | Primary folders | Done means |
|---|---|---|---|
| **Product Lead** | User, one-page PRD, scope cuts, showcase story, consent copy, README, demo script, video | `docs/`, `README.md` | Mentor sign-off on PRD; demo rehearsed 3×; cuts decided by freeze |
| **App Engineer** | Tray, overlay, hotkeys, library/search UI, onboarding, settings, indicator UI | `src/main/{tray,hotkeys,windows}.ts`, `src/renderer/*` | A stranger can use it unaided |
| **AI / Speech Engineer** | Whisper sidecar, VAD, chunking, queue, merger, echo dedupe, benchmark, summaries | `src/main/{stt,audio/vad,audio/chunker}`, `scripts/bench.ts`, `test/fixtures` | Benchmark targets in `01` §5 met |
| **Platform Engineer** | Audio capture (loopback + mic), WAV writer, SQLite/migrations, deletion, network guard, packaging, CI/build | `src/renderer/capture`, `src/main/{db,privacy,session,audio/wavWriter}`, `electron-builder.yml` | Clean-machine install runs end-to-end |

*With 3 people:* Platform + App merge their duties; with 5: add a QA/Design role owning test fixtures, onboarding copy, and the demo video.
**Contracts first:** `shared/types.ts`, `ipcChannels.ts` and `001_init.sql` are agreed in the first hour so all four roles can work in parallel against stubs.

## 2. Milestones

### M1 — "Thinnest Working Loop" (0–25% · hours 0–6)
**Goal:** Capture → transcribe → save, end to end. Ugly is fine.
**Exit demo:** Press a hotkey, play a YouTube clip + speak, stop, see both-sides text in a console/plain window, and see rows in SQLite.

| Role | Tasks |
|---|---|
| Product Lead | Name persona + moment; write one-page PRD (`01`); get mentor sign-off; define scope-cut list; request sample multi-speaker recordings |
| App Engineer | Electron scaffold, tray with Start/Stop, plain HTML overlay printing lines, global hotkey for start/stop |
| AI/Speech | Download whisper.cpp server + `base.en-q5_1`; wrapper `SttEngine`; transcribe a fixed WAV; basic energy VAD + chunker |
| Platform | Capture renderer: loopback + mic → 16 kHz frames → MessagePort; WAV writer; DB init + `sessions`/`segments`/FTS5; IPC contracts |
**Gate (hour 6): first end-to-end recording exists.** If Chromium loopback fails → trigger Fallback R1 (native capture) *now*.

### M2 — "Live and Searchable" (25–55% · hours 6–13)
**Exit demo:** Real Teams/Zoom call, live labeled overlay, library search finds a phrase.
| Role | Tasks |
|---|---|
| Product Lead | Test with a real call; refine PRD if needed; draft consent copy + privacy note skeleton; start README |
| App Engineer | Real overlay (always-on-top, states, partials), pause/resume hotkeys, library list + search + detail, indicator pill |
| AI/Speech | Per-channel pipelines, partial/final logic, queue priority, merger, hallucination guards, first benchmark run on F1–F2 |
| Platform | Session state machine, device-change handling, crash recovery, consent log, offline network guard, packaging spike (`electron-builder`) |
**Gate (hour 13):** 30-minute live call on Windows with no crash.

### M3 — "Make It Good + Trust" (55–85% · hours 13–20)
**Exit demo:** Full Wi-Fi-off demo flow works from the installer on a clean machine.
| Role | Tasks |
|---|---|
| Product Lead | Run unaided-user test (non-team person); finalize PRD/Privacy note; storyboard video; pick 1–2 stretch items **only if** M3 gates pass |
| App Engineer | Onboarding, settings, export, audio playback with You/Remote solo, a11y, polish |
| AI/Speech | Benchmark F1–F7; fix worst bottleneck (loop max 3×); Silero VAD upgrade if time; model auto-select |
| Platform | Deletion (overwrite + vacuum), auto-delete, installer + clean-machine test, `verify-offline.ps1`, log hygiene |
**Gate (hour 20):** Clean-machine install + 10-minute call + delete verified.

### M4 — "Demo Freeze" (85–100% · hours 20–24)
**Rules:** **Code freeze at 85%** except demo-blocking bugs (Product Lead approves each). Tag `v1.0-demo`. No dependency upgrades.
| Role | Tasks |
|---|---|
| Product Lead | Run the stage script (`07`) end-to-end 3×; record the 3-minute video; self-audit table; submit |
| App Engineer | Fix only P0 UI bugs; prep demo layout (display scaling, overlay position); pin Windows settings (notifications off, Focus Assist) |
| AI/Speech | Freeze model/params; prepare demo audio partner/clip; offline soak test |
| Platform | Build final installer + portable zip on the **demo laptop**; backup laptop image; README run-through on a fresh VM/machine; repo public check |
**Gate:** Two successful full rehearsals on the demo laptop, including Wi-Fi off; backup video recorded.

## 3. Daily Rituals
- 15-minute stand-up each 3 hours: *Did the loop run since last stand-up? What breaks the loop?*
- **Main branch always runs.** PRs < 1 hour old merged; `main` must pass `npm run smoke` (starts app, replays a fixture, asserts ≥ 1 segment saved).
- Working-demo check every milestone gate on the **demo laptop**, not dev laptops.
- AI-assistant rule: assistants read `docs/01..08` first; changes to contracts require editing the spec file in the same PR.

## 4. Risk Register (OS audio focus)

| ID | Risk | Likelihood | Impact | Mitigation | Trigger / Owner |
|---|---|---|---|---|---|
| R1 | Chromium loopback fails/unsupported on demo machine (driver, Electron version) | M | **Critical** | Test on demo laptop in hour 1; native fallback `vinxa-capture.exe` (NAudio/cpal) behind `AudioSource`; keep spike branch ready | Platform · M1 gate |
| R2 | Loopback captures nothing when output device is exclusive-mode / Bluetooth hands-free | M | High | Onboarding live meters; hint in overlay; advise standard output device; test BT headset profile | Platform |
| R3 | Sample-rate/format mismatches (44.1/48 kHz, 5.1) cause pitch/speed errors | M | High | Force AudioContext 16 kHz resample in worklet; unit test with 44.1/48 kHz fixtures | Platform |
| R4 | Default device changes mid-call (headset plug/unplug) | H | Med | `ondevicechange` rebuild, marker segment, tested in M2 | Platform |
| R5 | Echo/duplicate "You" lines on speakers | H | Med | Headset advice, AEC, echoDedupe, mic ducking | AI/Speech |
| R6 | Whisper too slow on demo CPU; lag grows | M | High | Auto model select via RTF; tiny.en fallback; drop partials when queue deep; Vulkan/CUDA build option | AI/Speech |
| R7 | Whisper hallucinations on silence/music | H | Med | VAD gating, blocklist, `no_speech_thold`, min chunk | AI/Speech |
| R8 | Meeting app blocks/ducks audio (e.g., Teams "communications activity" ducking, Zoom exclusive audio) | L | Med | Disable Windows "reduce other sounds" in demo setup; document; test | Platform |
| R9 | Native module (better-sqlite3) fails to rebuild for Electron | M | High | Use prebuilt binaries; pin Electron/ABI; `electron-rebuild` in CI; fallback `sql.js` is **not** acceptable for FTS5 volume: keep contingency `node:sqlite` if available | Platform |
| R10 | Global hotkey collisions (other apps own the combo) | M | Low | Rebind UI; defaults vetted against Zoom/Teams shortcuts | App |
| R11 | Overlay hidden behind full-screen app | M | High | `alwaysOnTop` level `screen-saver`; test with Zoom/Teams full-screen; borderless-window mode | App |
| R12 | Venue network/Wi-Fi unstable during demo | M | Med | The product is offline by design; recorded fallback video; mobile hotspot for the video call | Product |
| R13 | Antivirus/SmartScreen flags unsigned sidecar/installer on demo laptop | M | High | Whitelist; run from portable zip; test installer on demo laptop early | Platform |
| R14 | Microphone privacy toggles/permissions blocked in Windows settings | M | High | Onboarding detects and deep-links `ms-settings:privacy-microphone` | App |
| R15 | Scope creep into stretch goals | H | High | Scope-cut list in `01` §7; stretch only after M3 gate | Product |

## 5. Security Tasks per Milestone

| Milestone | Security Tasks | Owner | Rollback Tasks | Owner |
|---|---|---|---|---|
| **M1** | Sandbox + CSP on all renderers; sidecar loopback binding; IPC channel allowlist; `nodeIntegration: false` verified | Platform | Crash recovery for `ended_at IS NULL` sessions; WAV header repair on boot | Platform |
| **M2** | Sidecar auth token (per-run); IPC payload validation (Zod schemas); network guard (offline mode); indicator watchdog | Platform + App | DB migration rollback scripts (`_down.sql`); pre-migration backup; sidecar restart supervisor (max 3×) | Platform |
| **M3** | Full security audit checklist (`05` §6); binary/model SHA-256 verification; `verify-offline.ps1`; audit logging; user-only ACLs on data folder; `secure_delete=ON` verified; supply chain audit (`npm audit`) | Platform | Settings rollback (previous_value + undo toast); soft-delete window (30 s undo); auto-delete pin exemption; config corruption recovery; display state re-homing | Platform + App |
| **M4** | Security freeze (no new features); penetration test on IPC channels; final `verify-offline.ps1` on demo laptop; code-signing verification | All | Full deployment rollback test: install → update → rollback → verify data intact; crash-loop auto-revert tested | Platform |

## 6. Rollback Strategy per Risk

| Risk ID | Risk | Rollback / Recovery Strategy |
|---|---|---|
| R1 | Chromium loopback fails | Swap `AudioSource` to native sidecar (`vinxa-capture.exe`); `AudioSource` interface makes this a drop-in; spike branch kept ready; rollback = revert to Chromium path by toggling config flag |
| R2 | Loopback captures nothing (exclusive mode / BT) | Fall back to default device; onboarding detects and warns; rollback = device change handled by `ondevicechange` with auto-rebuild |
| R6 | Whisper too slow on demo CPU | Auto-select smaller model via RTF benchmark; rollback chain: `small.en` → `base.en` → `tiny.en`; model switch is instant (next chunk uses new model) |
| R7 | Whisper hallucinations | Tighten VAD thresholds + blocklist; rollback = loosen thresholds to previous values via Settings → "Reset VAD"; no data loss |
| R9 | Native module (`better-sqlite3`) fails to rebuild | Use prebuilt binaries; pin Electron ABI; rollback = restore from known-good `node_modules` snapshot; last-resort: `sql.js` (FTS5 limitations documented) |
| R13 | Antivirus flags sidecar/installer | Whitelist in Windows Defender; rollback = run from portable zip (no install); pre-tested on demo laptop |
| **NEW: R16** | Database migration corrupts data | Pre-migration backup auto-created; `_down.sql` rollback; atomic transactions; on failure, backup restored automatically |
| **NEW: R17** | Settings change breaks functionality | Previous values stored; undo toast for 60 s; factory reset available; backup created before bulk changes |
| **NEW: R18** | Security update breaks compatibility | Electron version pinned; updates tested in staging branch first; rollback = revert to previous pinned version via installer |

## 7. Definition of Done (project)
- [ ] All `01` must-haves M1–M8 pass on the demo laptop
- [ ] Benchmark file committed with before/after of worst-bottleneck fix
- [ ] README lets a stranger run it (`07` checklist)
- [ ] Privacy note, PRD, architecture diagram, video, public repo submitted

## Future Add-Ons
Stretch work is scheduled **only after the M3 gate** and recorded as `Addon ID` tickets (`08`). Each add-on estimates hours and names an owner; it cannot touch M1–M8 acceptance tests.
