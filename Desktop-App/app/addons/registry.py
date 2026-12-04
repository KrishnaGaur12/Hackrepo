"""Add-on implementations (A-02 Meeting Auto-Detect, A-04 Local Summary & CRM)."""
import json
import logging
import re
from datetime import datetime
from pathlib import Path

import psutil

from app.db.database import get_vinxa_data_dir
from app.privacy.network_guard import NetworkGuard

logger = logging.getLogger(__name__)

MEETING_PROCESSES = {
    "zoom.exe": "Zoom",
    "ms-teams.exe": "Microsoft Teams",
    "teams.exe": "Microsoft Teams",
    "webexmta.exe": "Webex",
    "ciscoCollabHost.exe": "Webex",
}

BROWSER_PROCESSES = {"chrome.exe", "msedge.exe", "firefox.exe", "brave.exe"}


def _is_mic_in_use_windows() -> bool:
    """Addon A-02 signal (b): check Windows CapabilityAccessManager ConsentStore."""
    try:
        import winreg
        root = winreg.HKEY_CURRENT_USER
        sub = r"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone\NonPackaged"
        with winreg.OpenKey(root, sub) as key:
            count = winreg.QueryInfoKey(key)[0]
            for i in range(count):
                name = winreg.EnumKey(key, i)
                with winreg.OpenKey(key, name) as app_key:
                    try:
                        stop_val, _ = winreg.QueryValueEx(app_key, "LastUsedTimeStop")
                        if stop_val == 0:
                            return True
                    except FileNotFoundError:
                        continue
    except Exception:
        pass
    return False


def detect_active_meeting() -> str | None:
    """Return detected meeting app name if meeting process + mic-in-use (or known call app) is active."""
    found_app = None
    has_browser = False
    try:
        for proc in psutil.process_iter(["name"]):
            pname = (proc.info.get("name") or "").lower()
            if pname in MEETING_PROCESSES:
                found_app = MEETING_PROCESSES[pname]
                break
            if pname in BROWSER_PROCESSES:
                has_browser = True
    except Exception:
        return None

    mic_busy = _is_mic_in_use_windows()
    if found_app and mic_busy:
        return found_app
    if has_browser and mic_busy:
        return "Browser Call"
    return None


def extract_rule_based_summary(segments: list[dict]) -> dict:
    """Addon A-04 v1: deterministic local extraction of Decisions, Actions, Open Questions."""
    decisions = []
    actions = []
    questions = []

    decision_re = re.compile(r"\b(decide|decided|agree|agreed|approved|finalize|finalized)\b", re.I)
    action_re = re.compile(r"\b(will|we'll|i'll|action item|follow up|send|prepare|schedule|by friday|by monday|next week)\b", re.I)

    for seg in segments:
        text = (seg.get("text") or "").strip()
        if not text or "★ bookmark" in text:
            continue
        speaker = "You" if seg.get("speaker") == "you" else "Remote"
        line = f"[{speaker}] {text}"
        if "?" in text and len(questions) < 6:
            questions.append(line)
        if decision_re.search(text) and len(decisions) < 6:
            decisions.append(line)
        elif action_re.search(text) and len(actions) < 8:
            actions.append(line)

    return {
        "decisions": decisions,
        "actions": actions,
        "questions": questions,
    }


def format_summary_markdown(summary: dict) -> str:
    parts = []
    if summary.get("decisions"):
        parts.append("## Decisions\n" + "\n".join(f"- {d}" for d in summary["decisions"]))
    if summary.get("actions"):
        parts.append("## Action Items\n" + "\n".join(f"- {a}" for a in summary["actions"]))
    if summary.get("questions"):
        parts.append("## Open Questions\n" + "\n".join(f"- {q}" for q in summary["questions"]))
    if not parts:
        return "No key decisions, action items, or questions detected."
    return "\n\n".join(parts)


def send_to_crm_mock(payload: dict) -> Path:
    """Save CRM note to local mock CRM outbox file."""
    out_dir = get_vinxa_data_dir() / "crm_mock"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_file = out_dir / "crm_notes.jsonl"
    entry = dict(payload)
    entry["sent_at"] = datetime.now().isoformat()
    with open(out_file, "a", encoding="utf-8") as f:
        f.write(json.dumps(entry) + "\n")
    return out_file


def send_to_crm_webhook(url: str, payload: dict, guard: NetworkGuard) -> bytes:
    """Send summary-only payload to webhook URL routed through NetworkGuard."""
    body = json.dumps(payload).encode("utf-8")
    return guard.request(
        url,
        data=body,
        headers={"Content-Type": "application/json"},
        timeout=5.0,
    )
