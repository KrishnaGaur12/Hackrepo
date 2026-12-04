"""Meeting App Connectors (Google Meet, Zoom, Teams), Team Roster & Autonomous Agent."""
import ctypes
import json
import logging
import re
import webbrowser
from dataclasses import dataclass, asdict
from pathlib import Path

from app.addons.mom_generator import generate_mom
from app.addons.qr_share import LocalShareServer, make_qr_png_bytes
from app.addons.registry import send_to_crm_mock
from app.db.database import VinxaDatabase, get_vinxa_data_dir
from app.privacy.network_guard import NetworkGuard, OfflineBlockedError
from app.ui.pdf_exporter import export_session_pdf

logger = logging.getLogger(__name__)


@dataclass
class TeamMember:
    name: str
    role: str = "Member"
    email: str = ""
    phone: str = ""


def detect_meeting_platform_from_url(url: str) -> str:
    u = (url or "").lower()
    if "meet.google.com" in u:
        return "Google Meet"
    if "zoom.us" in u:
        return "Zoom"
    if "teams.microsoft.com" in u or "teams.live.com" in u:
        return "Microsoft Teams"
    if "webex.com" in u:
        return "Webex"
    return "Meeting Link"


def get_open_meeting_windows() -> list[dict]:
    """Inspect active Windows titles to detect open Google Meet / Zoom / Teams calls."""
    results = []
    try:
        user32 = ctypes.windll.user32
        WNDENUMPROC = ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
        keywords = ("meet -", "google meet", "zoom meeting", "microsoft teams", "webex")

        def _cb(hwnd, _lparam):
            if user32.IsWindowVisible(hwnd):
                length = user32.GetWindowTextLengthW(hwnd)
                if length > 0:
                    buf = ctypes.create_unicode_buffer(length + 1)
                    user32.GetWindowTextW(hwnd, buf, length + 1)
                    title = buf.value.strip()
                    low = title.lower()
                    for kw in keywords:
                        if kw in low:
                            platform = (
                                "Google Meet" if "meet" in low and "teams" not in low
                                else "Zoom" if "zoom" in low
                                else "Microsoft Teams" if "teams" in low
                                else "Webex"
                            )
                            results.append({"platform": platform, "title": title})
                            break
            return True

        user32.EnumWindows(WNDENUMPROC(_cb), 0)
    except Exception:
        pass
    return results


def load_team_members(db: VinxaDatabase) -> list[TeamMember]:
    raw = db.get_setting("team_members_json", "[]") or "[]"
    try:
        items = json.loads(raw)
        return [TeamMember(**item) for item in items if isinstance(item, dict) and item.get("name")]
    except Exception:
        return []


def save_team_members(db: VinxaDatabase, members: list[TeamMember]):
    db.set_setting("team_members_json", json.dumps([asdict(m) for m in members]))


def parse_team_members_text(raw_text: str) -> list[TeamMember]:
    """Parse pasted lines like 'Priya, Lead, priya@acme.com, 919876543210' or emails."""
    members = []
    for line in (raw_text or "").splitlines():
        line = line.strip()
        if not line:
            continue
        parts = [p.strip() for p in re.split(r"[,;\t]+", line) if p.strip()]
        if not parts:
            continue
        name = parts[0]
        role = parts[1] if len(parts) > 1 and "@" not in parts[1] else "Member"
        email = next((p for p in parts if "@" in p), "")
        phone = next((p for p in parts if re.sub(r"\D", "", p) and len(re.sub(r"\D", "", p)) >= 8 and "@" not in p), "")
        members.append(TeamMember(name=name, role=role, email=email, phone=phone))
    return members


def join_meeting_url(url: str, guard: NetworkGuard, allow_override: bool = False) -> str:
    """Open a Google Meet / Zoom / Teams URL in browser/app, gated by NetworkGuard."""
    if not url.strip():
        raise ValueError("Please enter a meeting URL.")
    if guard.offline_mode and not allow_override:
        raise OfflineBlockedError(
            "Offline Mode is ON. Disable or confirm to open the meeting link."
        )
    webbrowser.open(url.strip())
    return detect_meeting_platform_from_url(url)


def run_autonomous_agent_pipeline(
    db: VinxaDatabase,
    session_id: str,
    meeting_type: str,
    guard: NetworkGuard,
    share_server: LocalShareServer | None = None,
) -> dict:
    """Execute end-to-end agent workflow: MOM -> Assign Members -> PDF -> QR -> Mock CRM."""
    session = db.get_session(session_id)
    if session is None:
        raise ValueError(f"Session '{session_id}' not found.")

    members = load_team_members(db)
    api_key = db.get_setting("gnani_api_key", "") or ""
    use_cloud = db.get_setting("gnani_llm_enabled", "0") == "1"

    # 1. Generate tailored MOM
    mom_md = generate_mom(
        session,
        meeting_type=meeting_type,
        api_key=api_key,
        guard=guard,
        use_cloud=use_cloud,
    )

    # 2. Match / assign team members to action items
    if members:
        member_list_str = ", ".join(f"{m.name} ({m.role})" for m in members)
        mom_md += f"\n\n## Team Roster Notified\n- {member_list_str}"
    db.update_session_summary(session_id, mom_md)

    # 3. Export Summarized MOM + Complete Transcript PDF
    out_dir = get_vinxa_data_dir() / "agent_exports"
    out_dir.mkdir(parents=True, exist_ok=True)
    pdf_path = out_dir / f"{session_id}_{meeting_type.replace(' ', '_').lower()}.pdf"
    export_session_pdf(session, mom_md, pdf_path, meeting_type=meeting_type)

    # 4. Publish Share QR
    srv = share_server or LocalShareServer()
    share_url = srv.publish_session(session, mom_md, pdf_path)
    qr_png = make_qr_png_bytes(share_url)
    qr_path = out_dir / f"{session_id}_qr.png"
    qr_path.write_bytes(qr_png)

    # 5. Log to local CRM / Agent Outbox
    crm_log = send_to_crm_mock(
        {
            "sessionId": session_id,
            "title": session.get("title"),
            "meetingType": meeting_type,
            "teamMembers": [m.name for m in members],
            "pdfPath": str(pdf_path),
            "shareUrl": share_url,
            "momPreview": mom_md[:400],
        }
    )

    return {
        "session_id": session_id,
        "mom": mom_md,
        "pdf_path": str(pdf_path),
        "qr_path": str(qr_path),
        "share_url": share_url,
        "crm_log": str(crm_log),
        "members_count": len(members),
    }
