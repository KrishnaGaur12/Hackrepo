"""Seed realistic demo sessions into %APPDATA%/Vinxa/vinxa.db for search & playback demos."""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.db.database import VinxaDatabase, get_vinxa_data_dir


def seed():
    db = VinxaDatabase(get_vinxa_data_dir() / "vinxa.db")
    now_ms = int(time.time() * 1000)

    demos = [
        {
            "id": "demo_q3_pricing",
            "title": "Teams · Acme Corp Q3 Pricing Review",
            "started_at": now_ms - 86400 * 1000 * 2,
            "duration_ms": 2700000,
            "detected_app": "Microsoft Teams",
            "consent": "banner_ack",
            "segments": [
                ("remote", 4000, 9500, "Thanks for joining. Let's review the Q3 pricing proposal."),
                ("you", 10000, 14500, "Sure, we prepared two enterprise tiers for the rollout."),
                ("remote", 15000, 21000, "Our target Q3 pricing is 42 thousand for the annual license."),
                ("you", 22000, 27000, "Agreed. We will send the updated contract by Friday."),
            ],
        },
        {
            "id": "demo_zoom_roadmap",
            "title": "Zoom · Northwind Security Audit",
            "started_at": now_ms - 86400 * 1000,
            "duration_ms": 1800000,
            "detected_app": "Zoom",
            "consent": "script_copied",
            "segments": [
                ("you", 2000, 7000, "Did your legal team approve the local-only NDA requirements?"),
                ("remote", 7500, 14000, "Yes, keeping audio on-device without cloud bots was mandatory."),
                ("you", 14500, 19500, "★ bookmark"),
                ("you", 20000, 25000, "We'll finalize the compliance checklist next week."),
            ],
        },
        {
            "id": "demo_meet_kickoff",
            "title": "Google Meet · Q4 Strategy Kickoff",
            "started_at": now_ms - 3600 * 1000 * 5,
            "duration_ms": 1200000,
            "detected_app": "Browser Call",
            "consent": "banner_ack",
            "segments": [
                ("remote", 3000, 8000, "What is our timeline for the EMEA launch?"),
                ("you", 8500, 13500, "We decided to target October 15 for phase one."),
            ],
        },
    ]

    for d in demos:
        if db.get_session(d["id"]) is not None:
            continue
        db.create_session(
            session_id=d["id"],
            title=d["title"],
            started_at_ms=d["started_at"],
            model="base.en",
            offline=True,
            detected_app=d["detected_app"],
        )
        for spk, t0, t1, txt in d["segments"]:
            db.insert_segment(d["id"], spk, t0, t1, txt, confidence=-0.15)
        db.log_consent(d["id"], d["consent"])
        db.finish_session(d["id"], d["started_at"] + d["duration_ms"], d["duration_ms"])

    db.close()
    print("Seeded demo sessions into vinxa.db")


if __name__ == "__main__":
    seed()
