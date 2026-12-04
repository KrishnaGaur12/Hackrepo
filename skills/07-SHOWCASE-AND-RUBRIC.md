# 07-SHOWCASE-AND-RUBRIC.md — Live Demo, Video, README, Self-Audit

**Owner:** Product Lead (with all roles as operators) · **Rule:** The product does the talking; slides only explain decisions.

## 1. Required Deliverables Checklist
| # | Deliverable | Where | Owner | Done |
|---|---|---|---|---|
| 1 | Working product, live in front of the jury (recorded fallback only if venue network fails) | Demo laptop | All | ☐ |
| 2 | One-page PRD | `docs/01-PRD.md` (+ PDF) | Product | ☐ |
| 3 | Architecture diagram (Mermaid: capture → saved notes, storage locations) | `docs/02-ARCHITECTURE.md` §3, also in README | Platform | ☐ |
| 4 | 3-minute demo video: one real conversation, end to end | `docs/demo.mp4` / link | Product | ☐ |
| 5 | Public GitHub repo with README anyone can run | GitHub | Platform | ☐ |
| 6 | Privacy and consent note | `docs/PRIVACY.md` (from `05` §7) | Product | ☐ |

## 2. Live Stage Demo Script (≈ 5 min; rehearse 3× on the demo laptop)

**Pre-stage setup (T-30 min)**
- Demo laptop on mains power, "Best performance" power mode, notifications/Focus Assist on, display scale fixed, overlay position set bottom-right.
- Vinxa installed from the **final installer**; model verified; library contains 2–3 pre-seeded sessions (`scripts/seed-demo-data.ts`) for search.
- Video call tool signed in; **demo partner** (teammate on a second device/phone, headset on, in another room or on a hotspot) ready. Output device = default; headset connected.
- Mobile hotspot ready as the call network; venue Wi-Fi is a *separate* toggle to switch off.
- Backup: second laptop with identical build; recorded fallback video loaded; `scripts/verify-offline.ps1` open in a terminal.

| Time | Presenter action | Say (short) | Must visibly work |
|---|---|---|---|
| 0:00 | Slide 1 only: persona "Priya, consultant" + the moment | "One consultant, any meeting tool, no setup per call." | n/a |
| 0:30 | Join a **real video call** with the partner (Teams/Zoom/Meet: pick the one the jury suggests if safe) | "The client chose this tool, not me." | Call connects, audio both ways |
| 0:50 | Press `Ctrl+Alt+R` with the call window focused | "One hotkey, from anywhere." | Overlay + red REC pill + tray red + consent banner |
| 1:00 | Click "I've informed everyone" / read the consent line aloud | "Consent first: it's a reminder, logged." | Consent logged |
| 1:15 | Both people speak; partner says a distinctive phrase with numbers ("Q3 pricing is 42 thousand") | "You on the left, Remote on the right, two real channels, not guesswork." | Labeled lines in ≤ 2.5 s |
| 2:00 | Interrupt each other briefly (crosstalk) | "Both sides captured at once." | ⇄ overlap marker; both transcribed |
| 2:20 | **Switch Wi-Fi OFF** (taskbar → Wi-Fi tile; also unplug Ethernet) and **show the OS Wi-Fi-off state on the projector**; open the Offline badge/counter ("Bytes sent: 0") | "Now the internet is gone, and nothing changes. Data never leaves this laptop." | 🔒 Offline badge; transcript continues |
| 2:30 | Keep speaking 30–45 s offline (the call audio from the partner continues via the **hotspot-connected phone speaker or pre-recorded clip played locally**: see note) | "Still live, still local." | Transcript continues with Wi-Fi off |
| 3:15 | `Ctrl+Alt+P` pause then resume | "Pause for sensitive moments; the indicator goes amber." | Amber state, mic indicator off |
| 3:30 | `Ctrl+Alt+S` stop; open Library with `Ctrl+Alt+L` | "Everything is saved locally." | Session appears |
| 3:45 | Search "pricing" → click the hit → audio seeks | "Find the exact moment later." | FTS5 result < 200 ms, highlighted |
| 4:15 | Delete the session; show confirmation toast; search again → 0 hits | "Delete means gone: audio, transcript, index." | Zero results |
| 4:30 | Switch Wi-Fi back ON; slide 2 (trade-offs: Electron + whisper.cpp, two-channel labeling, what we cut) | Product thinking in 20 seconds | n/a |
| 5:00 | Q&A | | |

**Offline note:** A live video call needs a network. Two safe options (decide in M4 and rehearse): **(A)** Run the call through a phone hotspot and switch off the *laptop's* Wi-Fi after the call is established: the in-progress remote audio will stop, so continue the demo with the partner's voice played from a local audio file/phone speaker next to the laptop. **(B)** Remote voice played from a local video file in the system output (proves system-audio capture offline). Say honestly which is used: "The call ends when the network drops, but the transcription engine keeps working with no network." Do **not** claim the call survives Wi-Fi off.

**Failure playbook (decide in advance):**
| Failure | Action (≤ 15 s) |
|---|---|
| No remote audio | Check output device, play local clip (B) |
| Lag > 5 s | Switch to tiny.en preset (`Settings → Model`), continue |
| Crash | Relaunch (< 5 s), previous session recovered; say so |
| Hotkey conflict | Use tray menu |
| Venue network dead | Run option B entirely; show recorded fallback video |
| Total failure | Backup laptop; then fallback video (allowed only for venue-network failure: say it plainly) |

## 3. 3-Minute Demo Video Storyboard (record in M4, one real conversation, no cuts inside the core flow)

| Time | Scene | Visual | Audio/VO |
|---|---|---|---|
| 0:00–0:15 | Hook | Consultant juggling Zoom/Teams/Meet tabs; text "Every call, every app, one transcript." | One-sentence VO of the problem |
| 0:15–0:35 | Setup shows no setup | Tray icon; press hotkey during a Teams call; overlay appears with consent banner | "One hotkey. No plugins." |
| 0:35–1:30 | **Real conversation** (unscripted-ish, 55 s) | Split view: call window + overlay live; You/Remote labels; crosstalk; accent | Real speech, minimal VO |
| 1:30–1:55 | Offline proof | Turn Wi-Fi off on screen; offline badge; transcription continues; `Bytes sent: 0` | "Nothing leaves the laptop." |
| 1:55–2:25 | Library | Stop; open library; search "pricing"; click-through to audio | "Find any moment." |
| 2:25–2:45 | Trust | REC pill, consent log, delete a session, search returns nothing | "Delete means gone." |
| 2:45–3:00 | Close | Benchmark numbers (WER, lag), architecture diagram flash, repo URL | "Open source. Runs on Windows today." |
Rules: 1080p, system audio included, captions on, no music over speech, ≤ 3:00 hard limit; export `.mp4` and host at an unlisted link as well as in the repo release.

## 4. Public Repo README Checklist
- [ ] Title, tagline, 1-paragraph product description, GIF of the overlay
- [ ] **Quick start** (copy-paste, tested on a clean machine): prerequisites (Windows 10/11, Node LTS, Git), `git clone`, `npm ci`, `npm run fetch-models` (checksums), `npm run dev`, `npm run dist`
- [ ] "Download prebuilt" link (portable zip) for jurors
- [ ] Hotkeys table; first-run walkthrough (3 steps)
- [ ] Architecture diagram (Mermaid) and "where data is stored" paragraph
- [ ] Privacy & consent summary + link to `docs/PRIVACY.md`; how to delete data
- [ ] Offline verification: `scripts/verify-offline.ps1`
- [ ] Benchmark summary table + link to full results
- [ ] Known limitations (Windows only, remote = one speaker label, SSD erase caveat)
- [ ] Tech stack + licenses of third-party models/libs (whisper.cpp MIT, Whisper models MIT, Electron MIT, etc.)
- [ ] Contributing/Add-on guide → `docs/08-ADDONS-AND-STRETCH-GOALS.md`
- [ ] Team and roles; "All code written during the build window" statement
- [ ] Troubleshooting: no system audio, mic blocked, SmartScreen, antivirus

## 5. Self-Audit Table (fill before submission; score honestly: evidence must be demonstrable)

| Rubric category | Weight | What jurors look for | Our evidence (link/test) | Self-score (0–10) | Weighted | Gap → fix before freeze |
|---|---|---|---|---|---|---|
| **Working product** | 30% | Runs live, end to end | Installer works on clean machine; M1–M8 checklist (`01`); 2 rehearsals pass | | | |
| **Product thinking** | 20% | Clear user, sharp scope, smart trade-offs | PRD with persona/moment, non-goals, cut list; 2-channel labeling decision; Electron decision | | | |
| **Transcription quality** | 15% | Accuracy, lag, speaker labels in real speech | Benchmark F1–F7 table (`03` §8), lag p50/p95, label accuracy, before/after fix | | | |
| **Experience and design** | 15% | Usable tomorrow without help | Unaided-user test result (time to first transcript), onboarding, overlay/library polish | | | |
| **Privacy and trust** | 10% | Consent, recording indicator, deletion, data handling | Indicator in 3 places, consent log, offline proof, delete verification (`05` §8) | | | |
| **Showcase** | 10% | Compelling live demo and story | Script rehearsed 3×, video ≤ 3:00, story arc (persona → moment → proof) | | | |
| **Total** | 100% | | | | **/100** | |

**Weighted score** = Σ (weight × score/10). Any category < 7/10 at the M3 gate → becomes an M4 P0 task owned by the matching role.

## 6. Jury Q&A Prep
- *Why Electron?* Loopback without native code; one language; fallback sidecar prepared.
- *How are speakers labeled?* Separate physical channels (mic vs loopback); no model guessing.
- *What if two remote people talk?* They share the "Remote" label; diarization is a documented add-on.
- *Is it legal?* We remind and log; consent law is the user's responsibility; indicator is non-hideable.
- *How private is deletion?* Overwrite + unlink + DB purge + vacuum; SSD caveat documented; encryption add-on path.
- *Accuracy numbers?* Show the benchmark table, including the worst-case set.

## Future Add-Ons
Demo scenes for stretch features are appended to §2 as **optional blocks** (e.g., "A-02 auto-detect prompt") and only included if their add-on passed acceptance in `08`. Never replace the core flow.
