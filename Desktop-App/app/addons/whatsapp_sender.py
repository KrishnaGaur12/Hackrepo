"""Direct WhatsApp sharing for Vinxa Desktop (Desktop deep link + WhatsApp Web)."""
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


def build_whatsapp_url(phone: str, message: str, prefer_desktop: bool = True) -> str:
    """Build a whatsapp:// or https://wa.me/ URL with URL-encoded text (capped for URL safety)."""
    digits = normalize_phone(phone)
    # Keep URL under ~3500 chars so Windows ShellExecute / browsers never truncate
    encoded = urllib.parse.quote(message[:1800], safe="")
    if prefer_desktop:
        if digits:
            return f"whatsapp://send?phone={digits}&text={encoded}"
        return f"whatsapp://send?text={encoded}"
    if digits:
        return f"https://wa.me/{digits}?text={encoded}"
    return f"https://wa.me/?text={encoded}"


def open_whatsapp_chat(phone: str, message: str, guard: NetworkGuard) -> str:
    """Launch WhatsApp Desktop/Web to send message, gated by NetworkGuard."""
    if guard.offline_mode:
        raise OfflineBlockedError(
            "Offline Mode is ON. Disable Offline Mode in Privacy/Tray to send via WhatsApp."
        )
    # Try WhatsApp Desktop URI first, then wa.me web link
    desktop_url = build_whatsapp_url(phone, message, prefer_desktop=True)
    web_url = build_whatsapp_url(phone, message, prefer_desktop=False)
    try:
        import os
        os.startfile(desktop_url)  # type: ignore[attr-defined]
        return desktop_url
    except Exception:
        webbrowser.open(web_url)
        return web_url
