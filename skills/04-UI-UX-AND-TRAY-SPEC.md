# 04-UI-UX-AND-TRAY-SPEC.md — UI/UX, Tray, Overlay, Hotkeys, Library

**Owner:** App Engineer · **Design goal (rubric: Experience 15%):** *usable tomorrow without help.* One hotkey to record; everything else optional.

## 1. UX Principles
1. **Zero per-call setup.** Default device selection = system defaults. No wizard per meeting.
2. **Always know the state.** Recording state is visible in tray icon, overlay, and taskbar overlay badge.
3. **Never block the meeting.** No modal dialogs while recording; all prompts are non-modal toasts.
4. **Keyboard first.** Every core action has a global hotkey.
5. **Ugly-but-working first** (M1), polish in M3.

## 2. System Tray

| State | Icon | Tooltip |
|---|---|---|
| Idle | Grey "V" | `Vinxa: idle (Ctrl+Alt+R to record)` |
| Recording | **Red dot** + "V" (animated pulse 1 Hz) | `Recording 00:12:31 · Offline` |
| Paused | Amber pause glyph | `Paused 00:12:31` |

**Left-click:** toggle overlay. **Right-click menu:**
```
● Start recording            Ctrl+Alt+R       (→ "Stop recording" when active)
⏸ Pause / Resume             Ctrl+Alt+P
■ Stop and save              Ctrl+Alt+S
──────────────
Show / hide live transcript  Ctrl+Alt+O
Open library                 Ctrl+Alt+L
──────────────
✓ Offline mode (network blocked)
   Microphone: <default device name>  ▸ (submenu)
   System audio: <default output name> ▸ (submenu)
──────────────
Privacy & consent…
Settings…
Quit Vinxa              (confirms if recording)
```
Closing any window **hides** it; the app lives in the tray. Single-instance lock. Optional "launch at login" (default off).

## 3. Global Hotkeys

| Action | Default | Behaviour |
|---|---|---|
| Start / **Stop** (toggle) | `Ctrl+Alt+R` | Idle → start. Recording → shows 3-second toast "Press again to stop" (second press within 3 s stops; prevents accidental stop). |
| Pause / Resume | `Ctrl+Alt+P` | Capture continues to be released while paused; indicator turns amber |
| Stop and save (immediate) | `Ctrl+Alt+S` | No confirmation |
| Toggle overlay | `Ctrl+Alt+O` | Show/hide, click-through toggle |
| Open library | `Ctrl+Alt+L` | |
| Add bookmark at current time | `Ctrl+Alt+B` | Inserts `★ bookmark` marker segment (nice-to-have) |

- Registered via `globalShortcut.register`; on conflict, show a toast and fall back to the settings screen to rebind. Persist in `settings`. Unregister on quit.
- Hotkey acknowledgement: short system beep **off by default**; overlay flashes status text ("● Recording started") for 1.5 s.

## 4. Floating Transcript Overlay

**Window:** frameless, transparent, `alwaysOnTop: true` (`'screen-saver'` level so it stays above full-screen meeting apps), `skipTaskbar: true`, `focusable: false` by default (never steals focus from the call), resizable, default 420×260 px, bottom-right, remembers position/size per display.

**Layout (top → bottom):**
1. **Header bar (always visible, cannot be hidden):** `● REC 00:12:31` (red dot pulsing) · `Offline` lock badge · level meters (You / Remote) · ⏸ ■ buttons · opacity slider · drag handle.
2. **Transcript body:** auto-scrolling list, newest at bottom.
   - `You` lines: right-aligned or blue chip; `Remote` lines: left-aligned or teal chip. Timestamp `mm:ss` in small grey.
   - Partial text: grey italic; replaced by final in place (no layout jump: reserve line height).
   - Overlap marker `⇄` for simultaneous speech.
   - Scroll lock: user scroll-up pauses auto-scroll; "↓ Jump to live" pill appears.
3. **Footer:** status line ("Listening…", "Catching up…", "No remote audio detected: check output device").

**Modes:** *Compact* (last 3 lines, 60 % opacity) and *Full*. **Click-through** (Ctrl+Alt+O twice) makes the body mouse-transparent while the header stays interactive. Font size A−/A+ (accessibility), high-contrast theme, text min 14 px.

## 5. Library Window

**Layout:** left = session list; right = detail; top = search box (autofocus on open).

- **Session row:** title (auto: `<detected app or "Meeting"> · <date>`), date/time, duration, first-line snippet, hit count when searching.
- **Search (FTS5):** debounced 150 ms; supports words, `"phrases"`, prefix `pric*`; filters chips: `You`/`Remote`, date range, `has bookmarks`. Results grouped by session with highlighted snippets (`<mark>`); click → opens session scrolled to the timestamp and seeks audio.
- **Session detail:** full transcript with speaker chips and timestamps; click a line to seek audio; Play/pause with solo toggles (You / Remote); inline rename; **Export** (`.md`, `.txt`, `.srt`); **Copy transcript**; **Delete session** (see `05`).
- **Empty state:** "No sessions yet: press **Ctrl+Alt+R** on your next call."
- **Performance targets:** list 100 sessions < 100 ms; search < 200 ms; virtualised list for long transcripts.

## 6. Onboarding (target: ≤ 3 min, ≤ 4 screens, skippable)

1. **Welcome:** "Every call, every app, one transcript." Single button *Get started*.
2. **Permissions & check:** mic permission prompt (OS); live meters for **Mic** and **System audio** with a "Play a sound / say hello" test; green ticks required to continue. Shows detected devices and a headset recommendation.
3. **Model check:** verifies `base.en` is present (bundled); runs 10-s benchmark and auto-selects model (see `03` §4). Progress bar; no network needed.
4. **Privacy & hotkeys:** explains consent reminder (see `05`), shows the hotkey cheat-sheet, toggle *Offline mode* (default **on**). Button *Done: press Ctrl+Alt+R to try*.
After completion, the overlay appears once with a sample "Try it" hint. Re-run via Settings → *Run setup check*.

## 7. Settings (minimal)
Devices (mic, system), hotkeys, overlay (size, opacity, font), model (auto/tiny/base/small), language, offline mode, data folder (read-only path + *Open folder*), auto-delete after N days (default off), consent reminder on/off (default on), **Delete all data**.

## 8. Notifications (toasts, non-modal, tray-anchored)
Recording started/stopped (with duration and "Open"), device changed, sidecar restarted, disk space < 1 GB, hotkey conflict, model missing. Never include transcript text in OS-level notifications.

## 9. Accessibility and Resilience
Keyboard reachable controls, ARIA roles on transcript (`role="log"`, `aria-live="polite"`), color is never the only state signal (text + icon). Handles DPI scaling, multi-monitor, display unplug (re-home overlay).

## 10. UI Security Controls

### 10.1 Overlay Security
| Control | Detail |
|---|---|
| No transcript in OS notifications | Toast notifications show session metadata only (duration, status); never transcript text; prevents lock-screen leakage |
| Overlay content protection | `setContentProtection(true)` on the overlay window when "Privacy mode" is enabled in Settings; prevents screen capture tools from reading the overlay content |
| Auto-hide on lock | When Windows session is locked (`powerMonitor.on('lock-screen')`), overlay hides automatically; re-shows on unlock only if recording is active |
| Clipboard security | "Copy transcript" clears the clipboard after 60 s (configurable); consent script copy clears after 120 s; prevents stale sensitive data in clipboard |

### 10.2 Library Security
| Control | Detail |
|---|---|
| Search query sanitization | FTS5 special characters (`*`, `OR`, `AND`, `NOT`, `"`) handled safely; no SQL injection possible through the search box |
| Export confirmation | Export to `.md`/`.txt`/`.srt` shows the destination path and warns if the path is a shared/cloud-synced folder (OneDrive, Dropbox, Google Drive detected by path patterns) |
| Session detail access | No deep-linking or URL-based access to sessions; all access through the in-app Library UI |

### 10.3 UI State Rollback
| Scenario | Recovery |
|---|---|
| Overlay accidentally closed during recording | Minimal 28 px "REC pill" remains always-on-top; click to re-expand; overlay state persisted and restored |
| Library window closed with unsaved edits (rename) | Edit auto-saved on blur; no explicit save needed; rename reverts on Escape key |
| Settings changed break hotkeys | Hotkey changes validated before applying; conflict detection; "Revert" button for 60 s after change; factory reset available |
| Font size makes overlay unreadable | Ctrl+0 resets to default (14 px); min/max bounds enforced (10–32 px) |
| Window position/size out of bounds | Validated against display geometry on every show; auto-corrected to nearest valid position |

## 11. Acceptance Criteria
- [ ] A new user records and sees a transcript within 3 minutes, unaided (test with a non-team member).
- [ ] All 3 recording hotkeys work while Zoom/Teams/Chrome is focused and in full-screen.
- [ ] Overlay never steals focus; stays visible over a full-screen meeting.
- [ ] Search finds a phrase said 40 minutes into a 60-minute session and seeks audio to ±1 s.
- [ ] Tray state matches recording state 100% of the time (automated test via `session:state`).
- [ ] No transcript text appears in Windows notification center or lock screen.
- [ ] Overlay auto-hides on screen lock and re-shows on unlock during active recording.
- [ ] Export to a cloud-synced folder shows a privacy warning before proceeding.
- [ ] "REC pill" persists when overlay is closed during recording; click restores full overlay.
- [ ] Hotkey conflict after settings change → revert available for 60 s via toast.

## Future Add-Ons
UI extension points: `onTrayMenu(items)`, overlay footer slots, library detail "Actions" menu. Specs in `08-ADDONS-AND-STRETCH-GOALS.md` (e.g., auto-detect prompt toast = A-02; CRM "Send to CRM" action = A-04).
