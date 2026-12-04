"""Vinxa Library Window widget: FTS5 search, session list, stereo solo playback, export, delete."""
import logging
import time
from datetime import datetime
from pathlib import Path

import numpy as np
import sounddevice as sd
import soundfile as sf
from PyQt6.QtCore import Qt, QTimer, pyqtSignal
from PyQt6.QtWidgets import (
    QComboBox,
    QFileDialog,
    QFrame,
    QHBoxLayout,
    QInputDialog,
    QLabel,
    QLineEdit,
    QListWidget,
    QListWidgetItem,
    QMessageBox,
    QPushButton,
    QSplitter,
    QStackedLayout,
    QTextBrowser,
    QVBoxLayout,
    QWidget,
)

from app.addons.registry import (
    extract_rule_based_summary,
    format_summary_markdown,
    send_to_crm_mock,
    send_to_crm_webhook,
)
from app.db.database import VinxaDatabase
from app.privacy.deletion import delete_session
from app.privacy.network_guard import NetworkGuard, OfflineBlockedError

logger = logging.getLogger(__name__)


def _fmt_ms(ms: int) -> str:
    sec = max(0, int(ms // 1000))
    m, s = divmod(sec, 60)
    return f"{m:02d}:{s:02d}"


def _fmt_dur(ms: int | None) -> str:
    if not ms:
        return "0:00"
    sec = max(0, int(ms // 1000))
    h, rem = divmod(sec, 3600)
    m, s = divmod(rem, 60)
    if h:
        return f"{h}:{m:02d}:{s:02d}"
    return f"{m}:{s:02d}"


class VinxaLibraryWidget(QWidget):
    """SQLite FTS5-backed session library with stereo solo playback and permanent delete."""

    session_deleted = pyqtSignal(str)

    def __init__(self, db: VinxaDatabase, network_guard: NetworkGuard, parent=None):
        super().__init__(parent)
        self.db = db
        self.network_guard = network_guard
        self._current_session_id: str | None = None
        self._current_session: dict | None = None
        self._speaker_filter: str | None = None
        self._bookmarks_only = False
        self._solo_mode = "both"  # "both" | "you" | "remote"
        self._audio_data: np.ndarray | None = None
        self._audio_sr = 16000
        self._is_playing = False

        self._search_timer = QTimer(self)
        self._search_timer.setSingleShot(True)
        self._search_timer.setInterval(150)
        self._search_timer.timeout.connect(self._execute_search)

        self._setup_ui()
        self.refresh_sessions()

    def _setup_ui(self):
        root = QVBoxLayout(self)
        root.setContentsMargins(8, 8, 8, 8)
        root.setSpacing(6)

        # --- Top Search Bar + Filter Chips ---
        search_row = QHBoxLayout()
        self.search_input = QLineEdit()
        self.search_input.setPlaceholderText(
            'Search all transcripts (FTS5: words, "exact phrase", prefix*)…'
        )
        self.search_input.textChanged.connect(lambda _: self._search_timer.start())
        search_row.addWidget(self.search_input, stretch=1)

        self._chip_all = QPushButton("All")
        self._chip_you = QPushButton("You")
        self._chip_remote = QPushButton("Remote")
        self._chip_bm = QPushButton("★ Bookmarks")
        for btn in (self._chip_all, self._chip_you, self._chip_remote, self._chip_bm):
            btn.setCheckable(True)
        self._chip_all.setChecked(True)
        self._chip_all.clicked.connect(lambda: self._set_filter(None, False))
        self._chip_you.clicked.connect(lambda: self._set_filter("you", self._bookmarks_only))
        self._chip_remote.clicked.connect(lambda: self._set_filter("remote", self._bookmarks_only))
        self._chip_bm.clicked.connect(
            lambda: self._set_filter(self._speaker_filter, self._chip_bm.isChecked())
        )
        for btn in (self._chip_all, self._chip_you, self._chip_remote, self._chip_bm):
            search_row.addWidget(btn)

        self._search_time_lbl = QLabel("")
        self._search_time_lbl.setStyleSheet("color: #a6adc8; font-size: 11px;")
        search_row.addWidget(self._search_time_lbl)
        root.addLayout(search_row)

        # --- Splitter: Left session/hit list, Right detail ---
        splitter = QSplitter(Qt.Orientation.Horizontal)
        root.addWidget(splitter, stretch=1)

        left_box = QWidget()
        left_lay = QVBoxLayout(left_box)
        left_lay.setContentsMargins(0, 0, 0, 0)
        self._list_widget = QListWidget()
        self._list_widget.itemClicked.connect(self._on_list_item_clicked)
        left_lay.addWidget(self._list_widget)
        self._empty_label = QLabel("No sessions yet: press Ctrl+Alt+R on your next call.")
        self._empty_label.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self._empty_label.setStyleSheet("color: #a6adc8; padding: 20px;")
        left_lay.addWidget(self._empty_label)
        splitter.addWidget(left_box)

        # Right detail
        right_box = QWidget()
        right_lay = QVBoxLayout(right_box)
        right_lay.setContentsMargins(6, 0, 0, 0)

        # Session header (Row 1: Title + Rename/Delete)
        title_row = QHBoxLayout()
        title_row.setSpacing(8)
        self._title_lbl = QLabel("Select a session")
        self._title_lbl.setStyleSheet(
            "font-family: 'Instrument Serif', 'Georgia', serif; font-size: 20px; font-weight: 500; color: #181816;"
        )
        title_row.addWidget(self._title_lbl, stretch=1)

        self._rename_btn = QPushButton("Rename")
        self._rename_btn.clicked.connect(self._rename_current)
        self._delete_btn = QPushButton("Delete")
        self._delete_btn.setStyleSheet(
            "QPushButton { background-color: #FCEAE6; color: #C03D22; border: 1px solid #F2C6BC; border-radius: 12px; padding: 5px 12px; }"
            "QPushButton:hover { background-color: #F8D6CE; }"
            "QPushButton:disabled { background-color: #F4F1EA; color: #8C887F; border: 1px solid #E6E1D6; }"
        )
        self._delete_btn.clicked.connect(self._delete_current)
        title_row.addWidget(self._rename_btn)
        title_row.addWidget(self._delete_btn)
        right_lay.addLayout(title_row)

        self._meta_lbl = QLabel("")
        self._meta_lbl.setStyleSheet("font-family: 'JetBrains Mono', 'Consolas', monospace; color: #5E5B54; font-size: 11px;")
        right_lay.addWidget(self._meta_lbl)

        # Clean Actions Toolbar (Row 2: MOM, PDF, WhatsApp, Share QR, Copy, Export, CRM)
        actions_row = QHBoxLayout()
        actions_row.setSpacing(6)
        self._summary_btn = QPushButton("Generate MOM")
        self._summary_btn.clicked.connect(self._generate_summary)
        self._pdf_btn = QPushButton("Export PDF…")
        self._pdf_btn.setStyleSheet(
            "QPushButton { background-color: #F2E7B8; color: #181816; font-weight: 600; border: 1px solid #262623; border-radius: 999px; padding: 6px 14px; }"
            "QPushButton:hover { background-color: #EAD996; }"
            "QPushButton:disabled { background-color: #F4F1EA; color: #8C887F; border: 1px solid #E6E1D6; }"
        )
        self._pdf_btn.clicked.connect(self._export_pdf)
        self._wa_btn = QPushButton("WhatsApp…")
        self._wa_btn.setStyleSheet(
            "QPushButton { background-color: #0F261C; color: #86C5A3; font-weight: 600; border: 1px solid #214536; border-radius: 999px; padding: 6px 14px; }"
            "QPushButton:hover { background-color: #163327; }"
            "QPushButton:disabled { background-color: #F4F1EA; color: #8C887F; border: 1px solid #E6E1D6; }"
        )
        self._wa_btn.clicked.connect(self._send_to_whatsapp)
        self._qr_btn = QPushButton("Share QR…")
        self._qr_btn.setStyleSheet(
            "QPushButton { background-color: #111110; color: #F7F5F0; font-weight: 600; border: 1px solid #262623; border-radius: 999px; padding: 6px 14px; }"
            "QPushButton:hover { background-color: #262623; }"
            "QPushButton:disabled { background-color: #F4F1EA; color: #8C887F; border: 1px solid #E6E1D6; }"
        )
        self._qr_btn.clicked.connect(self._share_qr)
        self._copy_btn = QPushButton("Copy")
        self._copy_btn.clicked.connect(self._copy_transcript)
        self._export_btn = QPushButton("Export…")
        self._export_btn.clicked.connect(self._export_transcript)
        self._crm_btn = QPushButton("CRM…")
        self._crm_btn.clicked.connect(self._send_to_crm)

        for b in (
            self._rename_btn,
            self._delete_btn,
            self._summary_btn,
            self._pdf_btn,
            self._wa_btn,
            self._qr_btn,
            self._copy_btn,
            self._export_btn,
            self._crm_btn,
        ):
            b.setEnabled(False)

        for b in (
            self._summary_btn,
            self._pdf_btn,
            self._wa_btn,
            self._qr_btn,
            self._copy_btn,
            self._export_btn,
            self._crm_btn,
        ):
            actions_row.addWidget(b)
        actions_row.addStretch()
        right_lay.addLayout(actions_row)

        # Playback + Meeting Type + Language Bar
        play_row = QHBoxLayout()
        self._play_btn = QPushButton("▶ Play")
        self._play_btn.setEnabled(False)
        self._play_btn.clicked.connect(self._toggle_play)
        play_row.addWidget(self._play_btn)

        self._stop_play_btn = QPushButton("■ Stop")
        self._stop_play_btn.setEnabled(False)
        self._stop_play_btn.clicked.connect(self._stop_audio)
        play_row.addWidget(self._stop_play_btn)

        play_row.addWidget(QLabel("Channel:"))
        self._solo_combo = QComboBox()
        self._solo_combo.addItems(["Both", "You (L)", "Remote (R)"])
        self._solo_combo.currentIndexChanged.connect(self._on_solo_changed)
        play_row.addWidget(self._solo_combo)

        play_row.addWidget(QLabel("Type:"))
        from app.addons.mom_generator import LANGUAGE_OPTIONS, MEETING_TYPES
        self._meet_type_combo = QComboBox()
        self._meet_type_combo.addItems(MEETING_TYPES)
        play_row.addWidget(self._meet_type_combo)

        play_row.addWidget(QLabel("Lang:"))
        self._lang_combo = QComboBox()
        saved_lang = self.db.get_setting("stt_language", "en") or "en"
        sel_idx = 0
        for i, (label, code) in enumerate(LANGUAGE_OPTIONS):
            self._lang_combo.addItem(label, code)
            if code == saved_lang:
                sel_idx = i
        self._lang_combo.setCurrentIndex(sel_idx)
        self._lang_combo.currentIndexChanged.connect(
            lambda idx: self.db.set_setting("stt_language", self._lang_combo.itemData(idx) or "en")
        )
        play_row.addWidget(self._lang_combo)
        play_row.addStretch()
        right_lay.addLayout(play_row)

        # Segments view layered over animated blurred waveform ribbon backdrop
        from app.ui.ribbon_backdrop import TranscriptRibbonBackdrop
        seg_stack_container = QWidget()
        seg_stack = QStackedLayout(seg_stack_container)
        seg_stack.setStackingMode(QStackedLayout.StackingMode.StackAll)

        self._segments_view = QTextBrowser()
        self._segments_view.setOpenLinks(False)
        self._segments_view.anchorClicked.connect(self._on_segment_anchor_clicked)
        self._segments_view.setStyleSheet(
            "QTextBrowser { background-color: rgba(255, 255, 255, 0.62); border: 1px solid #E6E1D6; border-radius: 12px; padding: 8px; }"
        )
        self._ribbon_backdrop = TranscriptRibbonBackdrop()
        seg_stack.addWidget(self._ribbon_backdrop)
        seg_stack.addWidget(self._segments_view)
        self._segments_view.raise_()
        right_lay.addWidget(seg_stack_container, stretch=1)

        # MOM / Summary box
        self._summary_box = QTextBrowser()
        self._summary_box.setMinimumHeight(140)
        self._summary_box.setMaximumHeight(230)
        self._summary_box.hide()
        right_lay.addWidget(self._summary_box)

        splitter.addWidget(right_box)
        splitter.setSizes([340, 680])

    def focus_search(self):
        self.search_input.setFocus()
        self.search_input.selectAll()

    def _set_filter(self, speaker: str | None, bookmarks: bool):
        self._speaker_filter = speaker
        self._bookmarks_only = bookmarks
        self._chip_all.setChecked(speaker is None and not bookmarks)
        self._chip_you.setChecked(speaker == "you")
        self._chip_remote.setChecked(speaker == "remote")
        self._chip_bm.setChecked(bookmarks)
        self._execute_search()

    def refresh_sessions(self):
        if self.search_input.text().strip() or self._speaker_filter or self._bookmarks_only:
            self._execute_search()
            return
        sessions = self.db.list_sessions(limit=200)
        self._list_widget.clear()
        self._empty_label.setVisible(len(sessions) == 0)
        self._list_widget.setVisible(len(sessions) > 0)
        self._search_time_lbl.setText(f"{len(sessions)} sessions")
        for s in sessions:
            dt = datetime.fromtimestamp(s["started_at"] / 1000.0).strftime("%b %d %H:%M")
            dur = _fmt_dur(s.get("duration_ms"))
            tags = []
            if s.get("consent_method") == "skipped":
                tags.append("no consent noted")
            if s.get("recovered"):
                tags.append("recovered")
            tag_str = f" [{', '.join(tags)}]" if tags else ""
            snip = (s.get("first_snippet") or "").strip()[:60]
            label = f"{s.get('title') or 'Meeting'} · {dt} ({dur}){tag_str}\n{snip}"
            item = QListWidgetItem(label)
            item.setData(Qt.ItemDataRole.UserRole, (s["id"], 0))
            self._list_widget.addItem(item)

        if sessions and (
            self._current_session_id is None
            or not any(s["id"] == self._current_session_id for s in sessions)
        ):
            self._list_widget.setCurrentRow(0)
            self.load_session(sessions[0]["id"])

    def _execute_search(self):
        q = self.search_input.text().strip()
        if not q and not self._speaker_filter and not self._bookmarks_only:
            self.refresh_sessions()
            return

        t0 = time.perf_counter()
        hits = self.db.search_segments(
            q, speaker_filter=self._speaker_filter, has_bookmarks=self._bookmarks_only
        )
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        self._search_time_lbl.setText(f"{len(hits)} hits ({elapsed_ms:.1f} ms)")

        self._list_widget.clear()
        self._empty_label.setVisible(len(hits) == 0)
        self._list_widget.setVisible(len(hits) > 0)
        if not hits:
            self._empty_label.setText("No matching transcript segments.")

        for h in hits:
            spk = "You" if h["speaker"] == "you" else "Remote"
            clean_snip = (h.get("snippet") or h["text"]).replace("<mark>", "[").replace("</mark>", "]")
            label = (
                f"{h.get('session_title') or 'Meeting'} @ {_fmt_ms(h['t_start_ms'])} ({spk})\n"
                f"{clean_snip}"
            )
            item = QListWidgetItem(label)
            item.setData(Qt.ItemDataRole.UserRole, (h["session_id"], h["t_start_ms"]))
            self._list_widget.addItem(item)

    def _on_list_item_clicked(self, item: QListWidgetItem):
        data = item.data(Qt.ItemDataRole.UserRole)
        if not data:
            return
        sid, seek_ms = data
        self.load_session(sid, seek_ms=seek_ms)

    def load_session(self, session_id: str, seek_ms: int = 0):
        self._stop_audio()
        session = self.db.get_session(session_id)
        if session is None:
            return
        self._current_session_id = session_id
        self._current_session = session
        self._audio_data = None

        self._title_lbl.setText(session.get("title") or "Meeting")
        dt = datetime.fromtimestamp(session["started_at"] / 1000.0).strftime("%Y-%m-%d %H:%M")
        dur = _fmt_dur(session.get("duration_ms"))
        mode = "Offline" if session.get("offline", 1) else "Online"
        consent = session.get("consent_method") or "none"
        self._meta_lbl.setText(
            f"{dt} · Duration {dur} · Model: {session.get('model') or 'base.en'} · "
            f"{mode} · Consent: {consent}"
        )

        for b in (
            self._rename_btn,
            self._summary_btn,
            self._crm_btn,
            self._copy_btn,
            self._export_btn,
            self._pdf_btn,
            self._wa_btn,
            self._qr_btn,
            self._delete_btn,
        ):
            b.setEnabled(True)

        has_audio = bool(session.get("audio_path") and Path(session["audio_path"]).exists())
        self._play_btn.setEnabled(has_audio)
        self._stop_play_btn.setEnabled(has_audio)

        from html import escape
        html_rows = []
        for seg in session.get("segments", []):
            is_you = seg["speaker"] == "you"
            spk = "You" if is_you else "Remote"
            spk_color = "#0F261C" if is_you else "#D9532F"
            ts = _fmt_ms(seg["t_start_ms"])
            txt = escape(seg["text"])
            html_rows.append(
                f"<div style='margin-bottom:7px;line-height:1.5;'>"
                f"<a href='seek:{seg['t_start_ms']}' style='color:#D9532F;font-family:\"JetBrains Mono\",Consolas,monospace;"
                f"font-weight:600;text-decoration:none;'>[{ts}]</a> "
                f"<b style='color:{spk_color};'>{spk}:</b> "
                f"<span style='color:#181816;'>{txt}</span>"
                f"</div>"
            )
        self._segments_view.setHtml(
            "".join(html_rows) or "<p style='color:#6E6F6A;'>No transcript segments in this session.</p>"
        )
        if seek_ms > 0 and has_audio:
            self._play_from_ms(seek_ms)

        if session.get("summary"):
            self._summary_box.setPlainText(session["summary"])
            self._summary_box.show()
        else:
            self._summary_box.hide()

    def _on_solo_changed(self, idx: int):
        self._solo_mode = ("both", "you", "remote")[idx]

    def _load_audio_if_needed(self) -> bool:
        if self._audio_data is not None:
            return True
        if not self._current_session:
            return False
        path = self._current_session.get("audio_path")
        if not path or not Path(path).exists():
            return False
        data, sr = sf.read(path, dtype="float32")
        self._audio_data = data
        self._audio_sr = sr
        return True

    def _play_from_ms(self, start_ms: int):
        if not self._load_audio_if_needed():
            return
        self._stop_audio()
        assert self._audio_data is not None
        start_sample = max(0, int((start_ms / 1000.0) * self._audio_sr))
        clip = self._audio_data[start_sample:].copy()
        if clip.ndim == 2 and clip.shape[1] >= 2:
            if self._solo_mode == "you":
                clip[:, 1] = 0.0
            elif self._solo_mode == "remote":
                clip[:, 0] = 0.0
        sd.play(clip, self._audio_sr)
        self._is_playing = True
        self._play_btn.setText("⏸ Playing…")

    def _toggle_play(self):
        if self._is_playing:
            self._stop_audio()
        else:
            self._play_from_ms(0)

    def _stop_audio(self):
        if self._is_playing:
            try:
                sd.stop()
            except Exception:
                pass
        self._is_playing = False
        self._play_btn.setText("▶ Play")

    def _on_segment_anchor_clicked(self, url):
        s = url.toString()
        if s.startswith("seek:") and self._play_btn.isEnabled():
            try:
                ms = int(s.split(":", 1)[1])
                self._play_from_ms(ms)
            except ValueError:
                pass

    def _on_segment_double_clicked(self, item: QListWidgetItem):
        seg = item.data(Qt.ItemDataRole.UserRole)
        if not seg:
            return
        new_text, ok = QInputDialog.getText(
            self, "Edit Segment", "Transcript text:", text=seg["text"]
        )
        if ok and new_text.strip():
            self.db.update_segment_text(seg["id"], new_text.strip())
            self.load_session(self._current_session_id)

    def _rename_current(self):
        if not self._current_session:
            return
        title, ok = QInputDialog.getText(
            self, "Rename Session", "Title:", text=self._current_session.get("title") or ""
        )
        if ok and title.strip():
            self.db.rename_session(self._current_session_id, title.strip())
            self.load_session(self._current_session_id)
            self.refresh_sessions()

    def _generate_summary(self):
        if not self._current_session:
            return
        from app.addons.mom_generator import generate_mom
        api_key = self.db.get_setting("gnani_api_key", "") or ""
        use_evon = self.db.get_setting("gnani_llm_enabled", "0") == "1"
        mtype = self._meet_type_combo.currentText()
        md = generate_mom(
            self._current_session,
            meeting_type=mtype,
            api_key=api_key,
            guard=self.network_guard,
            use_cloud=use_evon,
        )
        self.db.update_session_summary(self._current_session_id, md)
        self._current_session["summary"] = md
        self._summary_box.setPlainText(md)
        self._summary_box.show()

    def _send_to_crm(self):
        if not self._current_session:
            return
        summary = extract_rule_based_summary(self._current_session.get("segments", []))
        payload = {
            "sessionId": self._current_session["id"],
            "title": self._current_session.get("title"),
            "startedAt": self._current_session.get("started_at"),
            "durationMs": self._current_session.get("duration_ms"),
            "decisions": summary["decisions"],
            "actions": [{"text": a, "owner": "?"} for a in summary["actions"]],
            "recordRef": "crm-demo-001",
        }
        choice, ok = QInputDialog.getItem(
            self,
            "Send to CRM (Summary Only)",
            "Target CRM adapter:",
            ["Mock CRM (local file)", "Webhook URL (requires Offline Mode OFF)"],
            0,
            False,
        )
        if not ok:
            return
        if choice.startswith("Mock"):
            out = send_to_crm_mock(payload)
            QMessageBox.information(self, "CRM Sent", f"Summary saved to mock CRM:\n{out}")
        else:
            url, ok_u = QInputDialog.getText(self, "Webhook URL", "Enter webhook URL:")
            if not ok_u or not url.strip():
                return
            try:
                send_to_crm_webhook(url.strip(), payload, self.network_guard)
                QMessageBox.information(self, "CRM Sent", "Summary posted to webhook.")
            except OfflineBlockedError:
                QMessageBox.warning(
                    self,
                    "Blocked by Offline Mode",
                    "Offline Mode is ON. Disable Offline Mode in Settings/Tray to send to an external webhook.",
                )
            except Exception as e:
                QMessageBox.warning(self, "CRM Error", str(e))

    def _copy_transcript(self):
        if not self._current_session:
            return
        lines = []
        for s in self._current_session.get("segments", []):
            spk = "You" if s["speaker"] == "you" else "Remote"
            lines.append(f"[{_fmt_ms(s['t_start_ms'])}] {spk}: {s['text']}")
        from PyQt6.QtWidgets import QApplication
        QApplication.clipboard().setText("\n".join(lines))

    def _export_transcript(self):
        if not self._current_session:
            return
        path, selected_filter = QFileDialog.getSaveFileName(
            self,
            "Export Transcript",
            f"{self._current_session.get('title') or 'transcript'}.md",
            "Markdown (*.md);;Plain Text (*.txt);;SubRip (*.srt);;PDF Summary + Transcript (*.pdf)",
        )
        if not path:
            return
        if path.lower().endswith(".pdf"):
            self._export_pdf_to_path(path)
            return
        segs = self._current_session.get("segments", [])
        if path.endswith(".srt"):
            out = []
            for i, s in enumerate(segs, 1):
                t0 = _fmt_srt(s["t_start_ms"])
                t1 = _fmt_srt(s["t_end_ms"])
                spk = "You" if s["speaker"] == "you" else "Remote"
                out.append(f"{i}\n{t0} --> {t1}\n[{spk}] {s['text']}\n")
            content = "\n".join(out)
        elif path.endswith(".md"):
            out = [f"# {self._current_session.get('title') or 'Meeting'}\n"]
            for s in segs:
                spk = "You" if s["speaker"] == "you" else "Remote"
                out.append(f"- **[{_fmt_ms(s['t_start_ms'])}] {spk}:** {s['text']}")
            content = "\n".join(out)
        else:
            content = "\n".join(
                f"[{_fmt_ms(s['t_start_ms'])}] {'You' if s['speaker']=='you' else 'Remote'}: {s['text']}"
                for s in segs
            )
        Path(path).write_text(content, encoding="utf-8")

    def _export_pdf(self):
        if not self._current_session:
            return
        safe_name = "".join(
            c if c.isalnum() or c in (" ", "-", "_") else "_"
            for c in (self._current_session.get("title") or "meeting")
        ).strip()
        path, _ = QFileDialog.getSaveFileName(
            self,
            "Export Summarized Transcript PDF",
            f"{safe_name}.pdf",
            "PDF Document (*.pdf)",
        )
        if path:
            self._export_pdf_to_path(path)

    def _export_pdf_to_path(self, path: str):
        if not self._current_session:
            return
        self._generate_summary()
        summary_md = self._current_session.get("summary") or ""
        mtype = self._meet_type_combo.currentText()
        from app.ui.pdf_exporter import export_session_pdf
        out = export_session_pdf(
            self._current_session, summary_md, path, meeting_type=mtype
        )
        reply = QMessageBox.information(
            self,
            "PDF Exported",
            f"Summarized transcript PDF saved to:\n{out}\n\nOpen PDF now?",
            QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
            QMessageBox.StandardButton.Yes,
        )
        if reply == QMessageBox.StandardButton.Yes:
            import os
            try:
                os.startfile(str(out))
            except Exception:
                pass

    def _send_to_whatsapp(self):
        if not self._current_session:
            return
        from PyQt6.QtWidgets import QApplication, QCheckBox, QDialog, QTextEdit
        from app.addons.whatsapp_sender import format_whatsapp_message, open_whatsapp_chat

        if not self._current_session.get("summary"):
            self._generate_summary()
            self._current_session = self.db.get_session(self._current_session_id) or self._current_session

        dlg = QDialog(self)
        dlg.setWindowTitle("Send to WhatsApp")
        dlg.setMinimumSize(460, 380)
        lay = QVBoxLayout(dlg)

        row = QHBoxLayout()
        row.addWidget(QLabel("WhatsApp Phone (with country code):"))
        phone_edit = QLineEdit()
        phone_edit.setPlaceholderText("e.g. 919876543210")
        phone_edit.setText(self.db.get_setting("whatsapp_last_phone", "") or "")
        row.addWidget(phone_edit)
        lay.addLayout(row)

        inc_chk = QCheckBox("Include complete transcript (uncheck for Summary only)")
        inc_chk.setChecked(True)
        lay.addWidget(inc_chk)

        preview = QTextEdit()
        def _refresh_preview():
            msg = format_whatsapp_message(
                self._current_session,
                self._current_session.get("summary") or "",
                include_transcript=inc_chk.isChecked(),
            )
            preview.setPlainText(msg)
        inc_chk.toggled.connect(lambda _: _refresh_preview())
        _refresh_preview()
        lay.addWidget(preview, stretch=1)

        btn_row = QHBoxLayout()
        cancel_b = QPushButton("Cancel")
        cancel_b.clicked.connect(dlg.reject)
        send_b = QPushButton("Open in WhatsApp")
        send_b.setStyleSheet("background-color: #1e3a2f; color: #a6e3a1; font-weight: bold;")
        btn_row.addStretch()
        btn_row.addWidget(cancel_b)
        btn_row.addWidget(send_b)
        lay.addLayout(btn_row)

        def _do_send():
            phone = phone_edit.text().strip()
            self.db.set_setting("whatsapp_last_phone", phone)
            msg = preview.toPlainText().strip()
            QApplication.clipboard().setText(msg)
            try:
                open_whatsapp_chat(phone, msg, self.network_guard, allow_override=False)
                dlg.accept()
            except OfflineBlockedError:
                ans = QMessageBox.question(
                    dlg,
                    "Offline Mode is ON",
                    "Offline Mode is currently ON.\n\n"
                    "The message has been copied to your clipboard. "
                    "Do you want to open WhatsApp in your browser anyway?",
                    QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
                    QMessageBox.StandardButton.Yes,
                )
                if ans == QMessageBox.StandardButton.Yes:
                    open_whatsapp_chat(phone, msg, self.network_guard, allow_override=True)
                    dlg.accept()

        send_b.clicked.connect(_do_send)
        dlg.exec()

    def _share_qr(self):
        if not self._current_session:
            return
        from PyQt6.QtGui import QPixmap
        from PyQt6.QtWidgets import QApplication, QDialog
        from app.addons.qr_share import LocalShareServer, make_qr_png_bytes
        from app.db.database import get_vinxa_data_dir
        from app.ui.pdf_exporter import export_session_pdf

        self._generate_summary()
        mom_md = self._current_session.get("summary") or ""
        mtype = self._meet_type_combo.currentText()

        share_dir = get_vinxa_data_dir() / "shared"
        share_dir.mkdir(parents=True, exist_ok=True)
        pdf_path = share_dir / f"{self._current_session['id']}.pdf"
        export_session_pdf(self._current_session, mom_md, pdf_path, meeting_type=mtype)

        if not hasattr(self, "_share_server") or self._share_server is None:
            self._share_server = LocalShareServer()
        url = self._share_server.publish_session(self._current_session, mom_md, pdf_path)
        qr_bytes = make_qr_png_bytes(url)

        dlg = QDialog(self)
        dlg.setWindowTitle("Share Meeting QR (Transcript + Summarized PDF)")
        dlg.setMinimumWidth(380)
        lay = QVBoxLayout(dlg)

        info = QLabel(
            "Share this QR in your meeting. Anyone on the same Wi-Fi/hotspot\n"
            "can scan it to view the transcript & download the summarized PDF:"
        )
        info.setWordWrap(True)
        lay.addWidget(info)

        pix = QPixmap()
        pix.loadFromData(qr_bytes, "PNG")
        qr_lbl = QLabel()
        qr_lbl.setPixmap(pix.scaled(240, 240, Qt.AspectRatioMode.KeepAspectRatio))
        qr_lbl.setAlignment(Qt.AlignmentFlag.AlignCenter)
        lay.addWidget(qr_lbl)

        url_edit = QLineEdit(url)
        url_edit.setReadOnly(True)
        lay.addWidget(url_edit)

        row = QHBoxLayout()
        copy_b = QPushButton("Copy Link")
        copy_b.clicked.connect(lambda: QApplication.clipboard().setText(url))
        save_b = QPushButton("Save QR PNG…")
        def _save_qr():
            p, _ = QFileDialog.getSaveFileName(dlg, "Save QR Code", "meeting-qr.png", "PNG (*.png)")
            if p:
                Path(p).write_bytes(qr_bytes)
        save_b.clicked.connect(_save_qr)
        close_b = QPushButton("Close")
        close_b.clicked.connect(dlg.accept)
        row.addWidget(copy_b)
        row.addWidget(save_b)
        row.addStretch()
        row.addWidget(close_b)
        lay.addLayout(row)

        dlg.exec()

    def _delete_current(self):
        if not self._current_session:
            return
        sid = self._current_session["id"]
        reply = QMessageBox.question(
            self,
            "Permanently Delete Session",
            f"Delete '{self._current_session.get('title')}'?\n\n"
            "This permanently overwrites and deletes the audio file, transcript, and search index. "
            "Cannot be undone.",
            QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
            QMessageBox.StandardButton.No,
        )
        if reply != QMessageBox.StandardButton.Yes:
            return
        self._stop_audio()
        self._audio_data = None
        if delete_session(self.db, sid):
            self._current_session = None
            self._current_session_id = None
            self._segments_view.clear()
            self._title_lbl.setText("Session permanently deleted")
            self._meta_lbl.setText("")
            self.refresh_sessions()
            self.session_deleted.emit(sid)


def _fmt_srt(ms: int) -> str:
    sec, rem_ms = divmod(max(0, int(ms)), 1000)
    h, rem = divmod(sec, 3600)
    m, s = divmod(rem, 60)
    return f"{h:02d}:{m:02d}:{s:02d},{rem_ms:03d}"
