<div align="center">

# VaartaNotes

### *"Every call, every app, one transcript."*

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-1E1F1D?style=for-the-badge&logo=windows)](https://github.com/KrishnaGaur12/VelloeHack)
[![Python](https://img.shields.io/badge/Python-3.10%2B-123524?style=for-the-badge&logo=python&logoColor=8EEB6B)](https://github.com/KrishnaGaur12/VelloeHack)
[![UI](https://img.shields.io/badge/UI-PyQt6%20%2B%20Electron-D8CCF8?style=for-the-badge&logo=qt&logoColor=1A1A1A)](https://github.com/KrishnaGaur12/VelloeHack)
[![Web](https://img.shields.io/badge/Web-React%20%2B%20Vite-FAF8F4?style=for-the-badge&logo=react&logoColor=181816)](https://github.com/KrishnaGaur12/VelloeHack)
[![Offline](https://img.shields.io/badge/Offline%20Mode-100%25%20Local-8EEB6B?style=for-the-badge)](Desktop-App/docs/PRIVACY.md)
[![License](https://img.shields.io/badge/License-MIT-F4F3EF?style=for-the-badge)](Desktop-App/LICENSE)

**Zero bots. Zero plugins. 100% local by default.**  
Record any call on Zoom, Microsoft Teams, Google Meet, or any browser app with deterministic **You vs. Remote** speaker labels, live floating transcription, instant FTS5 search, meeting-type MOM & PDFs, WhatsApp sharing, and scannable QR codes.

</div>

---

## Screenshots

### Desktop App Workspace
![VaartaNotes Desktop App](ss/desktop-app-ui.png)

### Web Showcase & Direct Download
![VaartaNotes Web Landing](ss/website-landing-ui.jpg)

---

## Why VaartaNotes?

| Challenge with Cloud Note-Takers | How VaartaNotes Solves It |
|---|---|
| Joins as an awkward visible bot & needs host permission | **Invisible local capture** — records Mic + Windows WASAPI Loopback directly |
| Sends confidential client audio to third-party servers | **100% Offline by default** — `faster-whisper` runs locally with `NetworkGuard` (`0` bytes sent) |
| Guesses who is speaking in a mixed audio stream | **Physical two-channel separation** — Mic = `You`, Loopback = `Remote` |
| Hard to find exact quotes weeks later | **SQLite FTS5 Search** — finds any phrase across 100+ calls in `< 200 ms` with audio seek |

---

## Core Features (Built & Working)

- **Universal Call Capture:** Works with Zoom, Teams, Google Meet, Webex, Discord, or phone-on-speaker.
- **Live Floating Overlay & Minimal `REC` Pill:** Focus-safe always-on-top window with live partial/final text, `⇄` crosstalk markers, compact/click-through modes, and non-blocking consent banner.
- **Multi-Language Transcription:** Supports **English (`en`)**, **Auto-Detect (Multilingual)**, **Hindi**, **Gujarati**, **Marathi**, **Tamil**, **Telugu**, **Kannada**, **Malayalam**, **Bengali**, **Punjabi**, **Spanish**, **French**, and **German**.
- **Minutes of Meeting (MOM) & Tailored PDFs:** Generates structured MOMs for **Corporate**, **Educational**, **Family**, or **General** meetings and exports styled A4 PDFs (**MOM + Complete Transcript**).
- **Direct WhatsApp & LAN QR Sharing:**
  - **WhatsApp…:** Opens WhatsApp pre-filled with the meeting summary and transcript.
  - **Share QR…:** Spins up a local LAN server and generates a scannable QR code so participants on the same Wi-Fi/hotspot can read the transcript and download the summarized PDF.
- **Privacy & Permanent Delete:** Non-hideable recording indicator (tray, overlay, taskbar), logged consent acknowledgements, and zero-overwrite (`fsync` + `unlink` + FTS5 `VACUUM`) deletion.
- **Optional Cloud Add-On (Gnani Vachana):** Supports **Prisma v3.0** STT & **Evon v3.5** LLM summaries when Offline Mode is explicitly turned OFF.
- **Editorial Workspace & Ambient UI:** Warm cream canvas (`#FAF8F4`), jet-black navigation rail (`#111110`) with live bottom audio pulse, deep forest-green session list (`#0F261C`), animated curved waveform transcript backdrop, startup splash loader, and matching editorial popups (`Overlay`, `Onboarding`, `Privacy & Consent`).
- **One-Click Website Download:** Download the portable Windows build (`vaartanotes-desktop.exe`) directly from the web showcase at `/downloads/vaartanotes-desktop.exe`.

---

## Global Hotkeys

| Shortcut | Action |
|---|---|
| `Ctrl + Alt + R` | Start recording / Press twice within 3 s to stop |
| `Ctrl + Alt + P` | Pause / Resume (releases microphone while paused) |
| `Ctrl + Alt + S` | Stop and save immediately |
| `Ctrl + Alt + O` | Cycle overlay (Visible → Click-through → Hidden `REC` pill) |
| `Ctrl + Alt + L` | Open Library & focus FTS5 search |
| `Ctrl + Alt + B` | Drop a `★ bookmark` at the current timestamp |

---

## Architecture

```mermaid
flowchart LR
  MIC["Microphone (You)"] --> VAD1["ChannelVadChunker (you)"]
  SPK["WASAPI Loopback (Remote)"] --> VAD2["ChannelVadChunker (remote)"]
  MIC --> WAV["StereoWavWriter (L=You, R=Remote)"]
  SPK --> WAV
  VAD1 --> STT["LiveSttWorker (faster-whisper)"]
  VAD2 --> STT
  STT --> DEDUPE["EchoDedupe + Hallucination Guard"]
  DEDUPE --> DB[("SQLite + FTS5: vinxa.db")]
  DEDUPE --> OV["Floating Overlay + Live Tab"]
  DB --> LIB["Library (Search, MOM, PDF, WhatsApp, QR)"]
```

**Local Data Storage:**
- Database & Settings: `%APPDATA%\Vinxa\vinxa.db` (or `Desktop-App\vinxa_data\vinxa.db`)
- Stereo Audio (`L=You`, `R=Remote`): `%APPDATA%\Vinxa\audio\<sessionId>.wav`

---

## Quick Start (Windows 10/11)

### Option 1: Direct Portable Download (Website / `.exe`)

Download [`public/downloads/vaartanotes-desktop.exe`](public/downloads/vaartanotes-desktop.exe) directly from the website **Download → Download for Windows** menu (`/downloads/vaartanotes-desktop.exe`) and run it — no installer wizard required.

### Option 2: Run the Python Desktop App from Source

```powershell
git clone https://github.com/KrishnaGaur12/VelloeHack.git
cd VelloeHack\Desktop-App
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install PyQt6 faster-whisper pyaudiowpatch sounddevice soundfile pycaw comtypes pywin32 psutil scipy numpy pytest qrcode pillow gnani-vachana
.\.venv\Scripts\python.exe main.py
```

### Seed Demo Sessions, Run Tests & Verify Offline Mode

```powershell
cd Desktop-App
.\.venv\Scripts\python.exe scripts\seed_demo_data.py
.\.venv\Scripts\python.exe -m pytest tests/test_vinxa_core.py tests/test_tray_icon.py tests/test_recorder.py tests/test_config.py
powershell -ExecutionPolicy Bypass -File scripts\verify-offline.ps1
```

### Website, Electron App & Packaging

```powershell
npm install
npm run dev:web      # starts the Vite React landing & interactive UI showcase (http://localhost:5173)
npm run dev          # launches the Electron desktop app in dev mode
npm run typecheck    # runs TypeScript checks for web & Electron main/preload
npm run build:web    # builds static web showcase into dist-web/
npm run build:exe    # builds portable release/vaartanotes-desktop.exe
```

---

## Future Roadmap & Planned Features

> Dedicated space for upcoming capabilities and stretch goals (see [`skills/08-ADDONS-AND-STRETCH-GOALS.md`](skills/08-ADDONS-AND-STRETCH-GOALS.md) for add-on contracts).

> [!IMPORTANT]
> **Flagship Future Feature — Autonomous AI Voice Twin Agent (`F-00`):**  
> An AI meeting agent that **joins calls on your behalf** when you are unavailable or double-booked, **speaks in your own cloned voice** (e.g., via Gnani *Vachana VC v1* + *Prisma v3.0* + *Evon v3.5*), answers routine questions from your local knowledge base, and hands you a complete **MOM, summarized PDF, and transcript** when the call ends.

| ID | Feature | Description | Status |
|---|---|---|---|
| **F-00** | **Autonomous AI Voice Twin Agent** *(Highlighted)* | Joins meetings on your behalf, listens live, and speaks in your **cloned voice** with full post-call MOM & transcript | Highlighted |
| **F-01** | **Local Semantic Memory ("Ask Across All Calls")** | Vector embeddings (`sqlite-vec` / `all-MiniLM`) for natural-language Q&A across 500+ past meetings offline | Planned |
| **F-02** | **On-Device Small LLM (`llama.cpp` / Phi-4)** | Quantized local LLM for offline executive summaries, email drafts, and action extraction | Planned |
| **F-03** | **Hardware-Backed Encryption (`A-03`)** | Per-file AES-256-GCM audio encryption + SQLCipher DB with Windows DPAPI/TPM keys & instant crypto-erase | Planned |
| **F-04** | **Multi-Speaker Remote Diarization** | Local ONNX speaker embeddings to separate `Remote 1`, `Remote 2`, etc. without cloud uploads | Planned |
| **F-05** | **Live Late-Joiner Catch-Up** | One-click *"What did I miss?"* summary of the last 2–5 minutes + *"Say it in chat"* consent helper | Planned |
| **F-06** | **Live Fact & Contradiction Alerts** | Real-time FTS5/semantic lookup during calls to surface past commitments & pricing figures | Planned |
| **F-07** | **One-Click PII Redaction on Export** | Auto-mask phone numbers, emails, and IDs before exporting PDFs or sharing | Planned |
| **F-08** | **Calendar Auto-Briefing & Auto-Titling** | Read Outlook/ICS events to auto-name sessions and pre-load participant names into STT vocabulary | Planned |
| **F-09** | **Full CRM & Task Sync (`A-04`)** | Push approved Action Items directly to HubSpot, Jira, Linear, or Notion | Planned |
| **F-10** | **macOS ScreenCaptureKit Helper** | Native `SCStream` audio capture behind the same interface for cross-platform support | Planned |

*(Add new future ideas directly to the table above.)*

---

## Project Structure

```text
├── Desktop-App/             # VaartaNotes Python + PyQt6 Desktop App
│   ├── app/
│   │   ├── addons/          # MOM generator, QR share, WhatsApp, Gnani Vachana, Meet Agent
│   │   ├── audio/           # Dual-channel WASAPI/mic capture, VAD chunker, stereo WAV writer
│   │   ├── db/              # SQLite + FTS5 schema & crash recovery
│   │   ├── privacy/         # NetworkGuard & zero-overwrite deletion
│   │   ├── transcription/   # Live faster-whisper STT worker & echo dedupe
│   │   ├── ui/              # Main window, floating overlay, Library, PDF exporter, ribbon backdrop, dialogs
│   │   └── utils/           # Global hotkeys, config, platform & start-menu helpers
│   ├── resources/           # Stylesheet (style.qss), VaartaNotes logo & .ico favicon
│   ├── scripts/             # Demo seeder & offline network verification script
│   ├── tests/               # pytest unit & integration suite
│   └── main.py              # Desktop app entry point
├── src/                     # React + Vite Landing & Interactive Web Showcase
├── electron/                # Electron main & preload wrapper
├── public/                  # Static web assets & downloads/vaartanotes-desktop.exe
├── ss/                      # UI screenshots (desktop-app-ui.png, website-landing-ui.jpg)
├── skills/                  # 01-PRD.md .. 09-STEP-BY-STEP-BUILD-GUIDE.md
├── package.json             # Web / Electron scripts (dev:web, build:web, build:exe)
└── README.md                # Project documentation & roadmap
```

---

## Docs & Privacy

- **Privacy & Consent Note:** [`Desktop-App/docs/PRIVACY.md`](Desktop-App/docs/PRIVACY.md)
- **Specs & Architecture:** [`skills/01-PRD.md`](skills/01-PRD.md) – [`09-STEP-BY-STEP-BUILD-GUIDE.md`](skills/09-STEP-BY-STEP-BUILD-GUIDE.md)
