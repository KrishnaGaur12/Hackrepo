"""Tests for Vinxa Desktop core modules (DB/FTS5, Deletion, NetworkGuard, VAD, EchoDedupe, StereoWAV)."""
import tempfile
import time
import wave
from pathlib import Path

import numpy as np
import pytest

from app.addons.registry import extract_rule_based_summary
from app.audio.stereo_wav import StereoWavWriter
from app.audio.vad_chunker import ChannelVadChunker
from app.db.database import VinxaDatabase
from app.privacy.deletion import delete_session
from app.privacy.network_guard import NetworkGuard, OfflineBlockedError
from app.transcription.echo_dedupe import EchoDedupe, is_hallucination


def test_db_fts5_search_and_permanent_delete(tmp_path):
    db = VinxaDatabase(tmp_path / "vinxa.db")
    wav_file = tmp_path / "sess1.wav"
    wav_file.write_bytes(b"RIFF" + b"\xab" * 2048)

    db.create_session("sess1", "Teams · Q3 Pricing", 1700000000000, audio_path=str(wav_file))
    db.insert_segment("sess1", "remote", 1000, 4000, "Our target Q3 pricing is 42 thousand.")
    db.insert_segment("sess1", "you", 4500, 7000, "★ bookmark")
    db.log_consent("sess1", "banner_ack")
    db.finish_session("sess1", 1700000060000, 60000)

    hits = db.search_segments("pricing")
    assert len(hits) == 1
    assert "<mark>pricing</mark>" in hits[0]["snippet"].lower()

    bm_hits = db.search_segments("", has_bookmarks=True)
    assert len(bm_hits) == 1

    # Permanent delete
    assert delete_session(db, "sess1") is True
    assert not wav_file.exists()
    assert db.get_session("sess1") is None
    assert db.search_segments("pricing") == []
    db.close()


def test_fts5_search_latency_100_sessions(tmp_path):
    db = VinxaDatabase(tmp_path / "perf.db")
    for i in range(100):
        sid = f"s_{i}"
        db.create_session(sid, f"Call {i}", 1700000000000 + i * 1000)
        db.insert_segment(sid, "you", 0, 2000, f"General discussion item number {i}")
        if i == 77:
            db.insert_segment(sid, "remote", 2400000, 2405000, "Special Q3 pricing clause")
        db.finish_session(sid, 1700000060000 + i * 1000, 60000)

    t0 = time.perf_counter()
    hits = db.search_segments("pricing")
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    assert len(hits) == 1
    assert hits[0]["session_id"] == "s_77"
    assert elapsed_ms < 200.0
    db.close()


def test_crash_recovery_repairs_wav_header(tmp_path):
    db = VinxaDatabase(tmp_path / "rec.db")
    wav_path = tmp_path / "crash.wav"
    writer = StereoWavWriter(wav_path, sample_rate=16000)
    writer.write_mic(np.ones(16000, dtype=np.float32) * 0.1)
    writer.write_sys(np.ones(16000, dtype=np.float32) * 0.2)
    # Simulate crash by closing file handle without patching header
    writer._file.flush()
    writer._file.close()
    writer._closed = True

    db.create_session("crashed_1", "Crashed Call", 1700000000000, audio_path=str(wav_path))
    recovered = db.recover_crashed_sessions()
    assert recovered == ["crashed_1"]
    sess = db.get_session("crashed_1")
    assert sess["recovered"] == 1
    assert sess["duration_ms"] >= 950

    with wave.open(str(wav_path), "rb") as w:
        assert w.getnchannels() == 2
        assert w.getframerate() == 16000
        assert w.getnframes() == 16000
    db.close()


def test_network_guard_blocks_outbound():
    guard = NetworkGuard(offline_mode=True)
    assert guard.is_url_allowed("http://127.0.0.1:8080/inference") is True
    assert guard.is_url_allowed("https://api.openai.com/v1/chat") is False
    with pytest.raises(OfflineBlockedError):
        guard.request("https://example.com")
    assert guard.blocked_requests == 1
    ok, _ = guard.probe_egress()
    assert ok is True


def test_vad_chunker_emits_final_after_silence():
    vad = ChannelVadChunker("you", rms_threshold=0.01)
    sr = 16000
    t = np.linspace(0, 1.0, sr, endpoint=False, dtype=np.float32)
    # 1.0 s of 300 Hz speech-like tone (has zero-crossings) + 0.8 s silence
    voiced = 0.2 * np.sin(2 * np.pi * 300 * t)
    silence = np.zeros(int(0.8 * sr), dtype=np.float32)
    audio = np.concatenate([voiced, silence])

    emitted = vad.feed(audio, t0_ms=0)
    finals = [c for c in emitted if c.kind == "final"]
    assert len(finals) == 1
    assert finals[0].channel == "you"
    assert (finals[0].t_end_ms - finals[0].t_start_ms) >= 800


def test_echo_dedupe_and_hallucination():
    assert is_hallucination("Thank you.", 800, 0.005) is True
    assert is_hallucination("Let's review Q3 pricing.", 2000, 0.05) is False

    dedupe = EchoDedupe(window_ms=1500, similarity_threshold=0.8)
    dedupe.record_remote(5000, 8000, "Our target Q3 pricing is 42 thousand.")
    assert dedupe.is_echo(5200, 8100, "Our target Q3 pricing is 42 thousand") is True
    assert dedupe.is_echo(5200, 8100, "Completely different sentence here.") is False


def test_rule_based_summary():
    segs = [
        {"speaker": "remote", "text": "What is the launch date?"},
        {"speaker": "you", "text": "We decided to launch on October 15."},
        {"speaker": "you", "text": "I will send the updated contract by Friday."},
    ]
    res = extract_rule_based_summary(segs)
    assert len(res["questions"]) == 1
    assert len(res["decisions"]) == 1
    assert len(res["actions"]) == 1


def test_export_session_pdf(tmp_path):
    from PyQt6.QtWidgets import QApplication
    from app.ui.pdf_exporter import export_session_pdf

    app = QApplication.instance() or QApplication([])
    session = {
        "id": "pdf_test",
        "title": "Q3 Review Call",
        "started_at": 1700000000000,
        "duration_ms": 65000,
        "model": "base.en",
        "offline": 1,
        "consent_method": "banner_ack",
        "segments": [
            {"speaker": "remote", "t_start_ms": 1000, "text": "Let's finalize Q3 pricing."},
            {"speaker": "you", "t_start_ms": 4000, "text": "Agreed, I will send the deck Friday."},
        ],
    }
    pdf_path = tmp_path / "meeting.pdf"
    export_session_pdf(session, "## Decisions\n- Finalize Q3 pricing", pdf_path)
    assert pdf_path.exists()
    data = pdf_path.read_bytes()
    assert data.startswith(b"%PDF-")
    assert len(data) > 500


def test_whatsapp_message_and_offline_guard():
    from app.addons.whatsapp_sender import (
        build_whatsapp_url,
        format_whatsapp_message,
        open_whatsapp_chat,
    )

    session = {
        "title": "Acme Review",
        "segments": [{"speaker": "you", "t_start_ms": 5000, "text": "Hello team"}],
    }
    msg = format_whatsapp_message(session, "- Decision A", include_transcript=True)
    assert "*Acme Review*" in msg
    assert "Hello team" in msg

    url = build_whatsapp_url("+91 98765-43210", msg, prefer_desktop=True)
    assert url.startswith("whatsapp://send?phone=919876543210&text=")

    guard = NetworkGuard(offline_mode=True)
    with pytest.raises(OfflineBlockedError):
        open_whatsapp_chat("919876543210", msg, guard)


def test_mom_types_and_qr_share(tmp_path):
    import urllib.request
    from PyQt6.QtWidgets import QApplication
    from app.addons.mom_generator import generate_local_mom
    from app.addons.qr_share import LocalShareServer, make_qr_png_bytes
    from app.ui.pdf_exporter import export_session_pdf

    app = QApplication.instance() or QApplication([])
    session = {
        "id": "mom_qr_1",
        "title": "Architecture Sync",
        "started_at": 1700000000000,
        "duration_ms": 60000,
        "segments": [
            {"speaker": "you", "t_start_ms": 1000, "text": "We decided to use SQLite FTS5."},
            {"speaker": "remote", "t_start_ms": 4000, "text": "I will send the benchmark by Friday."},
        ],
    }

    corp_mom = generate_local_mom(session, "Corporate Meet")
    edu_mom = generate_local_mom(session, "Educational Meet")
    fam_mom = generate_local_mom(session, "Family Meet")
    assert "Action Items & Deliverables" in corp_mom
    assert "Assignments & Study Tasks" in edu_mom
    assert "Plans & Decisions" in fam_mom

    pdf_path = tmp_path / "share.pdf"
    export_session_pdf(session, corp_mom, pdf_path, meeting_type="Corporate Meet")

    srv = LocalShareServer()
    try:
        url = srv.publish_session(session, corp_mom, pdf_path)
        qr_png = make_qr_png_bytes(url)
        assert qr_png.startswith(b"\x89PNG")

        local_url = url.replace(url.split("/")[2], f"127.0.0.1:{srv._port}")
        html = urllib.request.urlopen(local_url, timeout=3).read().decode("utf-8")
        assert "Architecture Sync" in html
        pdf_bytes = urllib.request.urlopen(local_url + "meeting.pdf", timeout=3).read()
        assert pdf_bytes.startswith(b"%PDF-")
    finally:
        srv.stop()


def test_meet_agent_connectors_and_pipeline(tmp_path):
    from PyQt6.QtWidgets import QApplication
    from app.addons.meet_agent import (
        detect_meeting_platform_from_url,
        load_team_members,
        parse_team_members_text,
        run_autonomous_agent_pipeline,
        save_team_members,
    )

    app = QApplication.instance() or QApplication([])
    assert detect_meeting_platform_from_url("https://meet.google.com/abc-defg-hij") == "Google Meet"
    assert detect_meeting_platform_from_url("https://zoom.us/j/12345") == "Zoom"
    assert detect_meeting_platform_from_url("https://teams.microsoft.com/l/meetup-join/1") == "Microsoft Teams"

    db = VinxaDatabase(tmp_path / "agent.db")
    members = parse_team_members_text("Priya, Lead, priya@acme.com, 919876543210\nRahul, Eng, rahul@acme.com")
    save_team_members(db, members)
    assert len(load_team_members(db)) == 2

    db.create_session("ag_1", "Client Sync", 1700000000000)
    db.insert_segment("ag_1", "you", 1000, 4000, "We agreed to ship v1 on Monday.")
    db.finish_session("ag_1", 1700000060000, 60000)

    guard = NetworkGuard(offline_mode=True)
    res = run_autonomous_agent_pipeline(db, "ag_1", "Corporate Meet", guard)
    assert res["members_count"] == 2
    assert Path(res["pdf_path"]).exists()
    assert Path(res["qr_path"]).exists()
    assert "Team Roster Notified" in res["mom"]
    db.close()
