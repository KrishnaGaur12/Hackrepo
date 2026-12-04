# 03-AUDIO-AND-STT-PIPELINE.md — Audio Capture, VAD, Chunking, Whisper

**Owners:** Platform Engineer (capture, WAV, device handling) · AI/Speech Engineer (VAD, chunking, STT, labels, benchmark)

## 1. Design Principle: Two Physical Channels = Free Speaker Labels
Never mix audio before transcription. **Mic → "You". System loopback → "Remote".** Each channel has its own VAD, chunker and STT jobs. Labels are therefore deterministic, not inferred. (Multi-speaker separation inside "Remote" is a non-goal; see `08` for diarization.)

## 2. Capture Steps (Windows, Electron primary path)

1. **Main** registers the display-media handler once at startup:
   ```ts
   session.defaultSession.setDisplayMediaRequestHandler(async (req, cb) => {
     const sources = await desktopCapturer.getSources({ types: ['screen'] });
     cb({ video: sources[0], audio: 'loopback' });   // 'loopback' = system render mix (WASAPI loopback)
   });
   ```
2. **Capture renderer** acquires both streams:
   ```ts
   const sys = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
   sys.getVideoTracks().forEach(t => { t.stop(); sys.removeTrack(t); });   // keep audio only
   const mic = await navigator.mediaDevices.getUserMedia({
     audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 }
   });
   ```
   - `autoGainControl: false` keeps levels stable for VAD thresholds.
   - `echoCancellation: true` on the mic reduces remote voice leaking into "You" when on speakers (see §5).
3. Each stream → its own `AudioContext({ sampleRate: 16000 })` → `AudioWorkletNode` that emits **20 ms Int16 frames** (320 samples) with a timestamp from a shared `performance.now()` base. Frames are posted to Main over a `MessagePort`.
4. **Device changes:** subscribe to `navigator.mediaDevices.ondevicechange`; on change, rebuild streams within 1 s and insert a `[audio device changed]` marker segment. Loopback follows the default render device.
5. **Silence/low-volume sanity check** at start: if sys RMS is 0 for the first 5 s while a call is expected, show overlay hint "No remote audio detected: is the call output on the default device?"
6. **WAV writer (Main):** one stereo 16 kHz 16-bit file, **L = You, R = Remote**; written incrementally (header patched on stop; recoverable on crash). ≈ 115 MB/hour. Stereo-with-labels also enables the playback UI to solo each side.

### Native Fallback Capture (only if Chromium loopback fails on the demo machine)
`vinxa-capture.exe` (C#/NAudio `WasapiLoopbackCapture` + `WasapiCapture`, or Rust `cpal`) → resample to 16 kHz mono → write interleaved `[ch byte][len][pcm]` records to stdout. Main implements `AudioSource` over the pipe. Same downstream pipeline. Decision gate: **end of Milestone 1** (see `06`).

### macOS Path (documented, not built)
ScreenCaptureKit audio capture (`SCStream`, `capturesAudio = true`; macOS 13+) via a Swift helper, or BlackHole virtual device + Multi-Output Device. Same `AudioSource` interface.

## 3. VAD and Chunking (per channel, runs in Main worker thread)

| Parameter | Default | Notes |
|---|---|---|
| Frame | 20 ms | from worklet |
| VAD | Energy + zero-crossing gate for M1; **Silero VAD (ONNX, `onnxruntime-node`)** upgrade in M3 | Threshold tuned per channel |
| Speech start | 3 consecutive voiced frames (60 ms) | + 300 ms **pre-roll** buffer prepended |
| Speech end | **600 ms** continuous silence | Cut a "final" chunk |
| Max chunk | **15 s** | Force-cut at the lowest-energy frame in last 2 s |
| Min chunk | 400 ms | Drop shorter (clicks/breaths) |
| Partial cadence | every **1.5 s** while speech is ongoing | Re-transcribe the growing chunk (cap 8 s window) |
| Context prompt | last 200 chars of previous final text of same channel | Improves continuity; cleared after 30 s silence |

**Pipeline per channel:** frames → VAD state machine (`SILENCE ↔ SPEECH`) → buffer → on trigger create `SttJob { ch, pcm, t0, kind: 'partial'|'final' }`.

**Job queue:** single whisper-server instance processes one request at a time. Priority: `final` > `partial`; drop stale partials (a newer partial for the same utterance replaces the queued one). If queue depth > 3 finals, auto-disable partials and show "catching up" in the overlay.

**Hallucination guards:** skip jobs with mean RMS below noise floor; drop outputs matching a blocklist (`"Thank you."`, `"Thanks for watching"`, `"♪"`, empty brackets) when the chunk is < 1.5 s or low-energy; whisper params `temperature=0`, `no_speech_thold=0.6`, `suppress_non_speech_tokens=true`, `condition_on_previous_text` handled through the `prompt` field rather than the engine.

## 4. Whisper Sizing (CPU-first; test on the actual demo laptop in M1)

| Model (ggml) | Size | Realistic CPU RTF* | Use |
|---|---|---|---|
| `tiny.en-q5_1` | ~31 MB | ~0.1–0.2 | Emergency fallback / old laptops |
| **`base.en-q5_1`** | ~57 MB | ~0.2–0.4 | **Default for demo** (English, low latency) |
| `small.en-q5_1` | ~181 MB | ~0.6–1.2 | Quality mode if RTF < 0.5 on the laptop; GPU (CUDA/Vulkan build) |
| `small` / `medium` multilingual | larger | > 1.0 on CPU | Non-English, GPU only |

*Real-time factor = processing time ÷ audio duration; estimates, **measure yours**. With two channels both active, the effective load is the sum; budget RTF ≤ 0.35 per channel.

**Selection rule (auto at first run, via a 10-second benchmark clip):** pick the largest model whose measured RTF ≤ 0.35; otherwise step down. Threads: `physical_cores − 1`, max 8. Language: `en` fixed for demo (auto-detect adds latency); setting exposed.

**`faster-whisper` alternative:** if whisper.cpp binaries misbehave, run `faster-whisper` (CTranslate2, int8) in a Python sidecar exposing the same HTTP contract. `SttEngine` interface makes this swappable; do not build both unless M1 blocks.

**STT sidecar contract:** `POST http://127.0.0.1:<port>/inference` multipart (`file=wav`, `temperature=0`, `response_format=json`, `prompt=...`). Supervisor: spawn on app start, health-check `/` every 5 s, restart on crash (max 3), kill on quit. Bind to loopback only.

## 5. Echo and Crosstalk (speakers instead of headset)
Remote voice leaks into the mic → duplicate lines labeled "You". Mitigations, in order:
1. Recommend headset in onboarding; detect leak (mic text ≈ sys text, §5.3) and show "Use headphones for best accuracy".
2. Mic `echoCancellation: true`.
3. **Echo dedupe (`echoDedupe.ts`):** drop a "You" segment if a "Remote" segment overlaps within ±1.5 s and normalized-text similarity ≥ 0.8 (token Jaccard or Levenshtein ratio).
4. **Ducking:** if sys RMS is above threshold, raise mic VAD threshold by +6 dB.
Crosstalk (both speak) is correct by construction: both channels transcribe; the merger orders by `t_start_ms` and the overlay marks overlaps with `⇄`.

## 6. Merger and Live Display Logic
- Orders by `t_start_ms`; "partial" is shown in grey italics and replaced by the "final" for the same utterance id.
- Consecutive finals by the same speaker within 2 s merge visually (not in DB).
- Final segment is **written to SQLite before** `transcript:final` is emitted (never display what is not saved).

## 7. Post-Session Summary (stretch, AI/Speech owns)
MVP: none. M3 option A: deterministic "key sentences" extraction (questions, sentences with dates/numbers/"decide|agree|will|action"). Option B (see `08` A-04): local small LLM via `llama.cpp` server. Store in `sessions.summary`.

## 8. Real-Speech Benchmark Template

### 8.1 Fixture Set (record once, commit WAVs + reference transcripts to `test/fixtures/`)
| ID | Scenario | Duration | Channels | Notes |
|----|----------|----------|----------|-------|
| F1 | Clean 2-person call, headset | 3 min | stereo | Baseline |
| F2 | Accented speaker (non-native / regional) | 3 min | stereo | Team + provided sample recordings |
| F3 | Background noise (café/keyboard/fan) | 3 min | stereo | |
| F4 | Crosstalk / interruptions | 3 min | stereo | |
| F5 | Laptop speakers + mic (echo) | 3 min | stereo | Tests dedupe |
| F6 | Domain jargon (consulting terms, names, numbers) | 2 min | stereo | Tests prompt/vocabulary |
| F7 | Live real call (Zoom/Teams/Meet) | 10 min | live | End-to-end, not replayed |

### 8.2 Metrics and Method
- **WER** = (S + D + I) / N after normalization (lowercase, strip punctuation, numerals spelled consistently). Tool: Python `jiwer` or `scripts/bench.ts`.
- **Latency (final)** = `t_text_emitted − t_speech_end` (log both in Main with the shared clock; `speech_end` = VAD cut time).
- **Latency (first partial)** = `t_partial_emitted − t_speech_start`.
- **RTF** = STT wall time ÷ chunk duration. **CPU %** and **RAM** from Task Manager/`perf` snapshots.
- **Label accuracy** = correct speaker labels ÷ total reference segments.
- Run each fixture 3× and report median.

### 8.3 Results Table (fill in; commit as `docs/benchmark-YYYYMMDD.md`)
| Fixture | Model | Threads | WER % | Label acc. % | Final lag p50 / p95 (s) | RTF | CPU % | Worst error pattern | Fix applied |
|---|---|---|---|---|---|---|---|---|---|
| F1 | base.en-q5_1 | | | | | | | | |
| F2 | | | | | | | | | |
| F3 | | | | | | | | | |
| F4 | | | | | | | | | |
| F5 | | | | | | | | | |
| F6 | | | | | | | | | |
| F7 | | | | | | | | | |

### 8.4 Fix-the-Worst-One Loop (Build step 4)
1. Sort by (WER × stage importance). 2. Name the single worst bottleneck. 3. Apply one change (model size / VAD thresholds / chunk length / prompt / echo dedupe). 4. Re-run the same fixture. 5. Log before/after in the table. Repeat max 3 loops; freeze at Milestone 4.

## 9. Audio Pipeline Security

### 9.1 Capture Security
| Threat | Control |
|---|---|
| Audio data exfiltration from capture renderer | Capture renderer has `sandbox: true`, no `fs`, no `net`; audio frames flow only via `MessagePort` to Main; CSP `connect-src` blocks all external URLs |
| Man-in-the-middle on sidecar communication | STT sidecar bound to `127.0.0.1` only; per-run auth token on every request; no external network path exists |
| Audio buffer overflow / memory exhaustion | Ring buffer with fixed max size (60 s per channel); oldest frames dropped if consumer falls behind; memory watchdog in Main alerts if audio buffers exceed 200 MB |
| Unauthorized access to raw PCM in RAM | Frames zeroed immediately after WAV write + STT submission; `Int16Array.fill(0)` called on each frame after processing; not held in any cache |
| Rogue AudioWorklet injection | Worklet loaded from local `file://` path only (CSP enforced); no dynamic `import()` or `eval` in worklet context; worklet source integrity verified at build time |

### 9.2 STT Pipeline Security
| Threat | Control |
|---|---|
| Hallucination injection (adversarial audio) | Blocklist filtering for known hallucination patterns; confidence threshold (`no_speech_thold=0.6`); min chunk duration (400 ms); results with mean RMS below noise floor discarded |
| Model tampering | SHA-256 verification of model files at startup; models stored in read-only directory after download; tampered model → refuse to load, fall back to next valid model |
| Prompt injection via context | Context prompt limited to last 200 chars of same-channel final text; sanitized (control characters stripped); never includes user-editable content |
| Sidecar resource exhaustion | Sidecar monitored for CPU (> 95% for 30 s) and memory (> 2 GB); runaway inference killed and restarted; job timeout of 30 s per chunk |

### 9.3 Pipeline Rollback Mechanisms
| Scenario | Rollback Behaviour |
|---|---|
| VAD threshold miscalibration (too aggressive / too passive) | Per-channel VAD thresholds stored in `settings`; "Reset VAD" button in Settings restores defaults; threshold changes take effect on next chunk (no session restart needed) |
| Whisper model downgrade needed mid-session | Model switch queued; current in-flight job completes on old model; next job uses new model; no audio loss; marker segment `[model changed: base.en → tiny.en]` inserted |
| Chunker produces bad segments (too long / too short) | Chunker parameters (`max_chunk`, `min_chunk`, `silence_duration`) adjustable in Settings; changes apply to next chunk boundary; previous segments unchanged in DB |
| Echo dedupe incorrectly removes valid segments | Deduped segments stored in a `deduped_segments` shadow table (session-scoped) for the duration of the session; reviewable in Library → Session Detail → "Show removed duplicates"; user can restore individual segments |
| Entire STT pipeline fails | Audio WAV continues recording regardless of STT status; on STT recovery, the WAV can be re-transcribed via Library → Session → "Re-transcribe" (batch mode, processes entire WAV through the pipeline) |

## 10. Acceptance Criteria (pipeline)
- [ ] Two-sided call produces correctly labeled You/Remote transcript on F1 with WER ≤ 10%.
- [ ] Final-segment lag p50 ≤ 2.5 s on the demo laptop with both channels active.
- [ ] 60-minute run: no memory growth > 300 MB, no dropped-frame warnings.
- [ ] Wi-Fi off: identical behaviour; zero outbound packets (verify with `netstat`/Resource Monitor).
- [ ] Killing the sidecar mid-session recovers within 5 s without losing saved segments.
- [ ] Sidecar auth token validated on every STT request (test: request without token → 401).
- [ ] Model SHA-256 verified at startup; tampered model file → fallback to next valid model.
- [ ] Audio buffers zeroed after processing (verify with memory dump inspection in debug build).
- [ ] Re-transcribe from WAV produces segments matching original output (±5% WER tolerance).
- [ ] Echo deduped segments recoverable via "Show removed duplicates" in Library.

## Future Add-Ons
Hooks: custom `SttEngine` (cloud, diarization), vocabulary boosting, language auto-detect, `llama.cpp` summarizer. Specs go in `08-ADDONS-AND-STRETCH-GOALS.md`.
