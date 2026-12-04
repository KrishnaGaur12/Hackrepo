# Vinxa Desktop

> **"Every call, every app, one transcript."**

**Vinxa Desktop** is a Windows 10/11 desktop call recorder, live transcriber, and meeting assistant. It captures your microphone (**You**) and system/call audio (**Remote**) on separate physical channels—with **no bots joining the call** and **no per-app plugins**—and runs 100% locally by default.

---

## Key Features

- **Works With Any Meeting App:** Zoom, Microsoft Teams, Google Meet, Webex, Discord, or browser calls.
- **Deterministic Speaker Labels (`You` vs `Remote`):** Captures Microphone and Windows WASAPI Loopback separately so speaker labels are exact.
- **Live Floating Always-On-Top Overlay:** Streams live partial & final transcripts with overlap (`⇄`) markers, compact/click-through modes, minimal `REC` pill, and non-blocking consent reminder.
- **Global Hotkeys (Work in Any App):**
  - `Ctrl+Alt+R` — Start / Stop (3-second double-press confirm)
  - `Ctrl+Alt+P` — Pause / Resume (releases mic)
  - `Ctrl+Alt+S` — Stop & Save immediately
  - `Ctrl+Alt+O` — Toggle Overlay (Visible → Click-through → Hidden/Pill)
  - `Ctrl+Alt+L` — Open Library (FTS5 Search)
  - `Ctrl+Alt+B` — Add `★ bookmark`
- **SQLite FTS5 Search & Stereo Playback:** Instant full-text search across past calls (`< 200 ms`), with `Both`, `You (L)`, and `Remote (R)` solo playback.
- **Multi-Language Support:** English (`en`), Auto-Detect (Multilingual), Hindi (`hi`), Gujarati (`gu`), Marathi (`mr`), Tamil (`ta`), Telugu (`te`), Kannada (`kn`), Malayalam (`ml`), Bengali (`bn`), Punjabi (`pa`), Spanish (`es`), French (`fr`), and German (`de`).
- **Minutes of Meeting (MOM) & PDF Export:** Generates structured MOMs tailored for **Corporate**, **Educational**, **Family**, or **General** meetings and exports A4 PDFs (**Summary + Complete Transcript**).
- **Direct WhatsApp & QR Code Sharing:**
  - **WhatsApp…:** Opens WhatsApp (`wa.me`) pre-filled with the meeting summary & transcript.
  - **Share QR…:** Starts a local LAN HTTP server and generates a scannable QR code so participants on the same Wi-Fi/hotspot can view the transcript and download the summarized PDF.
- **100% Offline Mode & Permanent Delete:** `NetworkGuard` blocks outbound traffic by default (`Bytes sent: 0`), `faster-whisper` runs locally, and **Delete** overwrites audio files with zeros (`fsync` + `unlink`) and purges the FTS5 index.
- **Optional Cloud Add-On (Gnani Vachana):** Supports `Prisma v3.0` STT and `Evon v3.5` LLM summaries when Offline Mode is explicitly turned OFF.

---

## Quick Start (Windows 10/11)

```powershell
git clone https://github.com/KrishnaGaur12/Hackrepo.git
cd Hackrepo\Desktop-App
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install PyQt6 faster-whisper pyaudiowpatch sounddevice soundfile pycaw comtypes pywin32 psutil scipy numpy pytest qrcode pillow gnani-vachana
.\.venv\Scripts\python.exe main.py
```

### Seed Demo Calls & Run Tests

```powershell
cd Desktop-App
.\.venv\Scripts\python.exe scripts\seed_demo_data.py
.\.venv\Scripts\python.exe -m pytest tests/test_vinxa_core.py tests/test_tray_icon.py tests/test_recorder.py tests/test_config.py
```

### Verify Zero Outbound Network (Offline Proof)

```powershell
cd Desktop-App
powershell -ExecutionPolicy Bypass -File scripts\verify-offline.ps1
```

---

## Architecture

```mermaid
flowchart LR
  MIC["Microphone (You)"] --> VAD1["ChannelVadChunker (you)"]
  SPK["WASAPI Loopback (Remote)"] --> VAD2["ChannelVadChunker (remote)"]
  MIC --> WAV["StereoWavWriter (L=You, R=Remote)"]
  SPK --> WAV
  VAD1 --> STT["LiveSttWorker (faster-whisper base.en)"]
  VAD2 --> STT
  STT --> DEDUPE["EchoDedupe + Hallucination Guard"]
  DEDUPE --> DB[("SQLite + FTS5: vinxa.db")]
  DEDUPE --> OV["Floating Overlay + Live Tab"]
  DB --> LIB["Library (FTS5 Search, MOM, PDF, WhatsApp, QR)"]
```

**Local Data Storage:**
- Database & Settings: `%APPDATA%\Vinxa\vinxa.db` (or `Desktop-App\vinxa_data\vinxa.db` fallback)
- Stereo Audio: `%APPDATA%\Vinxa\audio\<sessionId>.wav`

---

## Privacy & Specifications

- Privacy & Consent Note: [`Desktop-App/docs/PRIVACY.md`](Desktop-App/docs/PRIVACY.md)
- Product & Engineering Specs: [`files (1)/01-PRD.md`](files%20(1)/01-PRD.md) – [`08-ADDONS-AND-STRETCH-GOALS.md`](files%20(1)/08-ADDONS-AND-STRETCH-GOALS.md)

### Known Limitations
- Windows 10/11 only (WASAPI loopback & Win32 hotkeys).
- Multi-speaker separation inside the `Remote` channel shares one `Remote` label.
- File zero-overwriting cannot guarantee forensic erasure on SSDs with wear-leveling or OS Volume Shadow Copies (use BitLocker for full-disk encryption).
