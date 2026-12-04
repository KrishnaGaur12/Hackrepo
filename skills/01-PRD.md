# 01-PRD.md — Vinxa Desktop: One-Page PRD

> **Tagline:** "Every call, every app, one transcript."
> **Track:** Desktop · **Primary OS:** Windows 10/11 · **Status:** Draft for mentor sign-off
> **THE RULE:** If it does not run live, it does not count.

## 1. Problem
Consultants join client meetings on whatever tool the client mandates (Zoom, Teams, Meet, or a phone on speaker). Built-in recorders are per-app, need host permission, or are unavailable. Cloud note-takers join as a visible bot, need per-call setup, and send confidential client audio to third parties. The result: missing notes, inconsistent formats, and client-data exposure.

## 2. Persona and Moment (one user, one moment)
**Persona: Priya, independent strategy consultant.** 4–6 client calls/day across 3+ meeting tools, on one Windows laptop, often on a headset. Client data is under NDA.

**The exact moment:** Priya joins a client's Teams call 30 seconds late. She presses one hotkey. Without opening settings or installing anything into Teams, both sides of the conversation are transcribed live in a small overlay. After the call she searches "Q3 pricing" across all past calls and finds the exact line.

**Job-to-be-Done:** *When I join any meeting on any tool, I want it recorded and transcribed with zero per-call setup, so I can stay present in the conversation and retrieve what was said later, without client audio leaving my laptop.*

## 3. Must-Haves (MVP, all must run live)
| ID | Requirement | Verifiable by |
|----|-------------|---------------|
| M1 | Capture system audio (WASAPI loopback) and microphone simultaneously as **separate channels** | Two-sided call transcribed with correct You/Remote labels |
| M2 | Works with any meeting app, no per-app plugin | Same build tested on Zoom, Teams, Meet (browser), phone-on-speaker |
| M3 | Live transcript in a floating always-on-top overlay | Text appears ≤ 2.5 s after speech ends |
| M4 | Global hotkeys: start / pause-resume / stop | Works while another app is focused |
| M5 | Local library of past sessions with full-text search (SQLite FTS5) | Query returns matching segments with timestamps in < 200 ms for 100 sessions |
| M6 | Fully local transcription (whisper.cpp); works with Wi-Fi off | Stage demo: Wi-Fi off, transcription continues |
| M7 | Persistent recording indicator + consent reminder + permanent delete | Privacy checklist in `05-PRIVACY-AND-CONSENT.md` passes |
| M8 | Runs on Windows from a clean install via README steps | Fresh-machine run by a teammate who did not write the code |

## 4. Non-Goals (strict; do not build, do not discuss during build)
- Joining calls as a bot or any per-app integration/plugin/extension.
- Video capture or screen recording.
- Multi-speaker diarization **within** the remote channel (remote = one label "Remote").
- Cloud sync, accounts, login, team sharing, mobile app.
- Translation, real-time coaching, sentiment analysis.
- macOS build (documented path only, see `03`/`08`).
- Perfect summaries. A basic post-session summary is a stretch, not MVP.

## 5. Success Metrics (measured on the benchmark in `03-AUDIO-AND-STT-PIPELINE.md`)
| Metric | Target | Stretch |
|--------|--------|---------|
| Final-segment latency (speech end → text on screen), `base.en` q5, CPU laptop | ≤ 2.5 s p50, ≤ 4 s p95 | ≤ 1.5 s p50 |
| Word error rate, clean headset speech | ≤ 10% | ≤ 7% |
| WER, accented / noisy / crosstalk set | ≤ 25% | ≤ 18% |
| Speaker label accuracy (You vs Remote) | ≥ 95% of segments | ≥ 98% |
| Hotkey → recording started | ≤ 500 ms | ≤ 250 ms |
| Time from install to first transcript (new user, no help) | ≤ 3 min | ≤ 90 s |
| Crash-free 60-minute recording | 5/5 runs | 10/10 |
| Network bytes sent during recording (offline mode) | 0 | 0 |
| Search latency, 100 sessions | < 200 ms | < 50 ms |

## 6. Constraints and Assumptions
- All code written during the build window; open-source libraries/models allowed.
- Windows 10 2004+ or 11, 8 GB RAM, no GPU required (CPU path is the baseline).
- Models are downloaded **before** the demo and bundled/cached; no download at runtime on stage.

## 7. Scope-Cut Order (Product Lead owns; cut from the top when time is short)
1. Summaries / CRM / encryption / auto-detect (stretch)
2. Library polish (tags, export)
3. Partial (streaming) hypotheses in the overlay, fall back to final-only
4. Pause/resume (keep start/stop)
**Never cut:** dual-channel capture, offline mode, indicator, delete.

## 8. Security and Rollback Requirements Summary
| Area | Key Controls | Spec Reference |
|---|---|---|
| **Process isolation** | Sandboxed renderers, CSP, no `nodeIntegration`, IPC validation | `02` §8 Layer 0–2 |
| **Sidecar security** | Loopback-only binding, per-run auth token, binary hash verification | `02` §8 Layer 3 |
| **Data-at-rest** | `secure_delete=ON`, user-only ACLs, zero-fill before delete, optional encryption (A-03) | `02` §8 Layer 4, `05` §5–6 |
| **Network security** | Offline mode default ON, request blocking, live counters, DNS leak prevention | `02` §8 Layer 5, `05` §4 |
| **Supply chain** | Dependency audit, lockfile integrity, pinned binaries/models with SHA-256 | `02` §8 Layer 6 |
| **Audio pipeline security** | Buffer zeroing, capture isolation, hallucination guards, model integrity | `03` §9 |
| **UI security** | No transcript in notifications, auto-hide on lock, clipboard clearing, export warnings | `04` §10 |
| **Add-on security** | Isolated DB/network/IPC, resource limits, error containment | `08` §1.1 |
| **Session rollback** | Crash recovery, WAV header repair, `recovered=1` flag | `02` §9.1 |
| **DB rollback** | Versioned `_down.sql` migrations, pre-migration backups, atomic transactions | `02` §9.1 |
| **Config rollback** | Settings snapshots, undo toast (60 s), factory reset | `02` §9.1 |
| **Sidecar rollback** | Auto-restart (max 3×), model fallback chain, version mismatch detection | `02` §9.2 |
| **Audio rollback** | Device re-acquisition, WAV repair, re-transcribe from WAV, echo dedupe recovery | `02` §9.3, `03` §9.3 |
| **Deployment rollback** | Installer versioning, crash-loop auto-revert, DB compatibility checks | `02` §9.5 |
| **Add-on rollback** | Disable/remove with data preservation, migration rollback, crash auto-disable | `08` §1.2 |
| **Deletion rollback** | 30 s soft-delete undo window, auto-delete pin exemption | `05` §6.3 |

## 9. Open Questions (resolve before coding)
- [ ] Which mentor signs off the PRD? (name/time)
- [ ] Demo laptop spec confirmed? (CPU model, RAM)
- [ ] Which meeting tool is used on stage?

## 10. Future Add-Ons
Add-ons are specified only in `08-ADDONS-AND-STRETCH-GOALS.md`. New requirements are added there with an `Addon ID`; they must not alter M1–M8 acceptance criteria.
