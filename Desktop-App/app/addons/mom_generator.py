"""Minutes of Meeting (MOM) generator tailored by meeting type (Corporate, Educational, Family, General)."""
import json
import re
from datetime import datetime

from app.addons.registry import extract_rule_based_summary
from app.privacy.network_guard import NetworkGuard

MEETING_TYPES = [
    "Corporate Meet",
    "Educational Meet",
    "Family Meet",
    "General Meet",
]

LANGUAGE_OPTIONS = [
    ("English (en)", "en"),
    ("Auto-Detect (Multilingual)", "auto"),
    ("Hindi (hi)", "hi"),
    ("Gujarati (gu)", "gu"),
    ("Marathi (mr)", "mr"),
    ("Tamil (ta)", "ta"),
    ("Telugu (te)", "te"),
    ("Kannada (kn)", "kn"),
    ("Malayalam (ml)", "ml"),
    ("Bengali (bn)", "bn"),
    ("Punjabi (pa)", "pa"),
    ("Spanish (es)", "es"),
    ("French (fr)", "fr"),
    ("German (de)", "de"),
]


def generate_local_mom(session: dict, meeting_type: str = "Corporate Meet") -> str:
    """Deterministic offline Minutes of Meeting (MOM) tailored to meeting_type."""
    segs = session.get("segments", [])
    extracted = extract_rule_based_summary(segs)
    title = session.get("title") or "Meeting"
    started_ms = session.get("started_at") or 0
    dt_str = (
        datetime.fromtimestamp(started_ms / 1000.0).strftime("%Y-%m-%d %H:%M")
        if started_ms
        else datetime.now().strftime("%Y-%m-%d %H:%M")
    )

    decisions = extracted["decisions"]
    actions = extracted["actions"]
    questions = extracted["questions"]

    # Extract key highlights from non-bookmark segments with timestamps
    highlights = []
    for s in segs:
        txt = (s.get("text") or "").strip()
        if txt and "★ bookmark" not in txt:
            sec = max(0, int((s.get("t_start_ms") or 0) // 1000))
            ts = f"{sec // 60:02d}:{sec % 60:02d}"
            spk = "You" if s.get("speaker") == "you" else "Remote"
            highlights.append(f"[{ts}] {spk}: {txt}")
        if len(highlights) >= 6:
            break

    lines = [f"# Minutes of Meeting ({meeting_type})", f"**Title:** {title}  |  **Date:** {dt_str}\n"]

    if meeting_type == "Corporate Meet":
        lines.append("## Attendees")
        lines.append("- You (Host / Local Mic)\n- Remote Participants\n")
        lines.append("## Discussion Summary")
        lines.extend(f"- {h}" for h in (highlights or ["No transcript segments recorded."]))
        lines.append("\n## Key Decisions")
        lines.extend(f"- {d}" for d in (decisions or ["See discussion summary above."]))
        lines.append("\n## Action Items & Deliverables")
        lines.extend(f"- {a}" for a in (actions or ["No explicit action items detected."]))
        lines.append("\n## Open Questions / Risks")
        lines.extend(f"- {q}" for q in (questions or ["None raised."]))
    elif meeting_type == "Educational Meet":
        lines.append("## Topic & Session Highlights")
        lines.extend(f"- {h}" for h in (highlights or ["No key highlights captured."]))
        lines.append("\n## Questions & Clarifications")
        lines.extend(f"- {q}" for q in (questions or ["No questions recorded."]))
        lines.append("\n## Assignments & Study Tasks")
        lines.extend(f"- {a}" for a in (actions or ["No assignments detected."]))
    elif meeting_type == "Family Meet":
        lines.append("## Conversation Highlights")
        lines.extend(f"- {h}" for h in (highlights or ["No highlights captured."]))
        lines.append("\n## Plans & Decisions")
        lines.extend(f"- {d}" for d in (decisions or ["No specific plans recorded."]))
        lines.append("\n## Reminders & Follow-ups")
        lines.extend(f"- {a}" for a in (actions or ["No reminders detected."]))
    else:
        lines.append("## Key Takeaways")
        lines.extend(f"- {h}" for h in (highlights or ["No highlights captured."]))
        lines.append("\n## Decisions")
        lines.extend(f"- {d}" for d in (decisions or ["None."]))
        lines.append("\n## Action Items")
        lines.extend(f"- {a}" for a in (actions or ["None."]))
        lines.append("\n## Open Questions")
        lines.extend(f"- {q}" for q in (questions or ["None."]))

    return "\n".join(lines)


def generate_mom(
    session: dict,
    meeting_type: str,
    api_key: str,
    guard: NetworkGuard,
    use_cloud: bool = False,
) -> str:
    """Generate MOM using Gnani Evon v3.5 if online+enabled, else local deterministic MOM."""
    if use_cloud and not guard.offline_mode and api_key:
        try:
            from app.addons.gnani_provider import VACHANA_CHAT_URL
            segs = session.get("segments", [])
            transcript_txt = "\n".join(
                f"{'You' if s['speaker']=='you' else 'Remote'}: {s['text']}"
                for s in segs
            )
            prompt = (
                f"Generate structured Minutes of Meeting (MOM) for a '{meeting_type}'. "
                "Use clear markdown headings (##) appropriate for this meeting type "
                "(e.g., Corporate: Decisions, Action Items, Risks; Educational: Key Concepts, Q&A, Assignments; "
                "Family: Highlights, Plans, Reminders). Only state facts from the transcript."
            )
            payload = {
                "model": "evon-v3.5",
                "messages": [
                    {"role": "system", "content": prompt},
                    {"role": "user", "content": f"Title: {session.get('title')}\n\n{transcript_txt[:12000]}"},
                ],
                "temperature": 0.2,
                "max_tokens": 700,
                "reasoning_effort": "none",
            }
            raw = guard.request(
                VACHANA_CHAT_URL,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json", "X-API-Key-ID": api_key},
                timeout=20.0,
            )
            data = json.loads(raw.decode("utf-8"))
            return data["choices"][0]["message"]["content"].strip()
        except Exception:
            pass
    return generate_local_mom(session, meeting_type)
