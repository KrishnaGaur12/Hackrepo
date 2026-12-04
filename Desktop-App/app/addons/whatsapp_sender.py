"""Direct WhatsApp sharing for Vinxa Desktop (WhatsApp Web / Desktop via wa.me)."""
import re
import urllib.parse
import webbrowser

from app.privacy.network_guard import NetworkGuard, OfflineBlockedError


def normalize_phone(raw: str) -> str:
    """Keep digits only (with country code, e.g. '919876543210')."""
    return re.sub(r"\D", "", raw or "")


def format_whatsapp_message(session: dict, summary_md: str = "", include_transcript: bool = True) -> str:
    """Format a clean WhatsApp-ready message with *bold* markdown."""
    title = session.get("title") or "Meeting Transcript"
    parts = [f"*{title}*"]
    if summary_md and summary_md.strip():
        parts.append("\n*Summary:*\n" + summary_md.strip())
    if include_transcript:
        lines = []
        for seg in session.get("segments", []):
            sec = max(0, int(seg.get("t_start_ms", 0) // 1000))
            ts = f"{sec // 60:02d}:{sec % 60:02d}"
            spk = "You" if seg.get("speaker") == "you" else "Remote"
            lines.append(f"[{ts}] *{spk}:* {seg.get('text', '').strip()}")
        if lines:
            parts.append("\n*Transcript:*\n" + "\n".join(lines))
    return "\n".join(parts)


def build_whatsapp_url(phone: str, message: str, prefer_desktop: bool = False) -> str:
    """Build a https://wa.me/ or whatsapp:// URL with URL-encoded text."""
    digits = normalize_phone(phone)
    encoded = urllib.parse.quote(message[:1800], safe="")
    if prefer_desktop:
        if digits:
            return f"whatsapp://send?phone={digits}&text={encoded}"
        return f"whatsapp://send?text={encoded}"
    if digits:
        return f"https://wa.me/{digits}?text={encoded}"
    return f"https://wa.me/?text={encoded}"


def open_whatsapp_chat(phone: str, message: str, guard: NetworkGuard, allow_override: bool = False) -> str:
    """Open WhatsApp Web/Desktop to send message, gated by NetworkGuard unless confirmed."""
    if guard.offline_mode and not allow_override:
        raise OfflineBlockedError(
            "Offline Mode is ON. Confirm or disable Offline Mode to open WhatsApp."
        )
    web_url = build_whatsapp_url(phone, message, prefer_desktop=False)
    webbrowser.open(web_url)
    return web_url
