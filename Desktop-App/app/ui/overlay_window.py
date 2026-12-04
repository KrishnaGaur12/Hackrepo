"""Floating always-on-top live transcript overlay + minimal REC pill (04-UI-UX-AND-TRAY-SPEC.md §4)."""
from PyQt6.QtCore import Qt, QTimer, pyqtSignal, QPoint
from PyQt6.QtGui import QColor, QFont, QGuiApplication
from PyQt6.QtWidgets import (
    QApplication,
    QFrame,
    QHBoxLayout,
    QLabel,
    QProgressBar,
    QPushButton,
    QScrollArea,
    QSlider,
    QVBoxLayout,
    QWidget,
)

from app.recording.recorder import RecordingState

CONSENT_SCRIPT = (
    "Heads-up: I'm recording and transcribing this call on my laptop for my own notes. "
    "The audio stays on my device. Is everyone okay with that?"
)


def _fmt_mmss(ms: int) -> str:
    sec = max(0, int(ms // 1000))
    m, s = divmod(sec, 60)
    return f"{m:02d}:{s:02d}"


def _fmt_hhmmss(sec_float: float) -> str:
    total = max(0, int(sec_float))
    h, rem = divmod(total, 3600)
    m, s = divmod(rem, 60)
    return f"{h:02d}:{m:02d}:{s:02d}"


class RecPillWindow(QWidget):
    """Minimal 28 px always-on-top REC pill shown if overlay is closed while recording."""

    expand_requested = pyqtSignal()

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setWindowFlags(
            Qt.WindowType.FramelessWindowHint
            | Qt.WindowType.WindowStaysOnTopHint
            | Qt.WindowType.Tool
            | Qt.WindowType.WindowDoesNotAcceptFocus
        )
        self.setAttribute(Qt.WidgetAttribute.WA_ShowWithoutActivating, True)
        self.setFixedHeight(28)
        self.setStyleSheet(
            "QWidget { background: #1E1F1D; color: #FF6C4C; border: 1.5px solid #FF6C4C; "
            "border-radius: 14px; font-weight: bold; font-size: 12px; }"
        )
        lay = QHBoxLayout(self)
        lay.setContentsMargins(10, 2, 10, 2)
        self._label = QLabel("● REC 00:00:00  (click to expand)")
        lay.addWidget(self._label)
        self.adjustSize()
        self._position_bottom_right()

    def _position_bottom_right(self):
        screen = QGuiApplication.primaryScreen()
        if screen:
            geo = screen.availableGeometry()
            self.move(geo.right() - self.width() - 20, geo.bottom() - self.height() - 20)

    def update_state(self, state: RecordingState, elapsed_s: float):
        if state == RecordingState.PAUSED:
            self._label.setText(f"⏸ PAUSED {_fmt_hhmmss(elapsed_s)}  (expand)")
            self.setStyleSheet(
                "QWidget { background: #1E1F1D; color: #D8CCF8; border: 1.5px solid #D8CCF8; "
                "border-radius: 14px; font-weight: bold; font-size: 12px; }"
            )
        else:
            self._label.setText(f"● REC {_fmt_hhmmss(elapsed_s)}  (expand)")
            self.setStyleSheet(
                "QWidget { background: #1E1F1D; color: #FF6C4C; border: 1.5px solid #FF6C4C; "
                "border-radius: 14px; font-weight: bold; font-size: 12px; }"
            )
        self.adjustSize()

    def mousePressEvent(self, event):
        if event.button() == Qt.MouseButton.LeftButton:
            self.expand_requested.emit()
        super().mousePressEvent(event)


class OverlayWindow(QWidget):
    """Floating always-on-top live transcript overlay."""

    pause_resume_requested = pyqtSignal()
    stop_requested = pyqtSignal()
    consent_action = pyqtSignal(str)  # 'banner_ack' | 'script_copied' | 'skipped'
    auto_detect_record_requested = pyqtSignal()

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setWindowFlags(
            Qt.WindowType.FramelessWindowHint
            | Qt.WindowType.WindowStaysOnTopHint
            | Qt.WindowType.Tool
            | Qt.WindowType.WindowDoesNotAcceptFocus
        )
        self.setAttribute(Qt.WidgetAttribute.WA_ShowWithoutActivating, True)
        self.setWindowTitle("VaartaNotes Live Transcript")
        self.resize(520, 300)
        self.setMinimumSize(460, 190)

        self._drag_pos: QPoint | None = None
        self._state = RecordingState.IDLE
        self._offline = True
        self._compact = False
        self._click_through = False
        self._font_size = 14
        self._scroll_locked = False
        self._pulse_on = True
        self._partial_labels: dict[tuple[str, int], QWidget] = {}
        self._last_final_speaker: str | None = None
        self._last_final_end_ms: int = -999999

        self._pulse_timer = QTimer(self)
        self._pulse_timer.setInterval(500)
        self._pulse_timer.timeout.connect(self._on_pulse)

        self._toast_timer = QTimer(self)
        self._toast_timer.setSingleShot(True)
        self._toast_timer.timeout.connect(self._hide_toast)

        self._consent_timer = QTimer(self)
        self._consent_timer.setSingleShot(True)
        self._consent_timer.timeout.connect(self._hide_consent_banner)

        self._setup_ui()
        self._position_bottom_right()

    def _position_bottom_right(self):
        screen = QGuiApplication.primaryScreen()
        if screen:
            geo = screen.availableGeometry()
            self.move(geo.right() - self.width() - 24, geo.bottom() - self.height() - 24)

    def _setup_ui(self):
        self.setStyleSheet(
            """
            QWidget#OverlayRoot {
                background-color: #FAF8F4;
                border: 1.5px solid #262623;
                border-radius: 18px;
                color: #181816;
            }
            QFrame#OverlayHeader {
                background-color: #111110;
                border-top-left-radius: 16px;
                border-top-right-radius: 16px;
                border-bottom: 1px solid #262623;
            }
            QPushButton {
                background-color: #262623;
                color: #F7F5F0;
                border: none;
                border-radius: 8px;
                padding: 4px 8px;
                font-size: 11px;
                font-weight: 500;
            }
            QPushButton:hover { background-color: #3A3A35; }
            QProgressBar {
                background-color: #214536;
                border: none;
                border-radius: 3px;
                max-height: 5px;
            }
            QProgressBar::chunk { background-color: #86C5A3; border-radius: 3px; }
            """
        )
        root = QVBoxLayout(self)
        root.setContentsMargins(0, 0, 0, 0)
        root.setSpacing(0)

        self._container = QWidget(self)
        self._container.setObjectName("OverlayRoot")
        root.addWidget(self._container)

        main_lay = QVBoxLayout(self._container)
        main_lay.setContentsMargins(0, 0, 0, 8)
        main_lay.setSpacing(6)

        # --- Header bar (always visible, cannot be hidden) ---
        self._header = QFrame()
        self._header.setObjectName("OverlayHeader")
        self._header.setFixedHeight(40)
        h_lay = QHBoxLayout(self._header)
        h_lay.setContentsMargins(12, 4, 10, 4)
        h_lay.setSpacing(6)

        self._rec_label = QLabel("○ IDLE 00:00:00")
        self._rec_label.setStyleSheet("font-family: 'JetBrains Mono', Consolas, monospace; font-weight: 600; font-size: 11.5px; color: #E6E1D6;")
        h_lay.addWidget(self._rec_label)

        self._offline_badge = QLabel("🔒 Offline")
        self._offline_badge.setStyleSheet(
            "background: #0F261C; color: #86C5A3; border: 1px solid #214536; border-radius: 8px; "
            "padding: 2px 7px; font-family: 'JetBrains Mono', Consolas, monospace; font-size: 10px; font-weight: 600;"
        )
        h_lay.addWidget(self._offline_badge)

        # Mini You / Remote level meters
        self._you_meter = QProgressBar()
        self._you_meter.setRange(0, 100)
        self._you_meter.setTextVisible(False)
        self._you_meter.setFixedWidth(28)
        self._you_meter.setToolTip("You (Mic) level")
        h_lay.addWidget(self._you_meter)

        self._rem_meter = QProgressBar()
        self._rem_meter.setRange(0, 100)
        self._rem_meter.setTextVisible(False)
        self._rem_meter.setFixedWidth(28)
        self._rem_meter.setStyleSheet("QProgressBar::chunk { background-color: #94e2d5; }")
        self._rem_meter.setToolTip("Remote (System) level")
        h_lay.addWidget(self._rem_meter)

        h_lay.addStretch()

        self._pause_btn = QPushButton("⏸")
        self._pause_btn.setToolTip("Pause / Resume (Ctrl+Alt+P)")
        self._pause_btn.clicked.connect(self.pause_resume_requested)
        h_lay.addWidget(self._pause_btn)

        self._stop_btn = QPushButton("■")
        self._stop_btn.setToolTip("Stop & Save (Ctrl+Alt+S)")
        self._stop_btn.setStyleSheet("QPushButton { background: #F2E7B8; color: #181816; border: 1px solid #262623; font-weight: bold; }")
        self._stop_btn.clicked.connect(self.stop_requested)
        h_lay.addWidget(self._stop_btn)

        self._compact_btn = QPushButton("▾")
        self._compact_btn.setToolTip("Toggle Compact / Full")
        self._compact_btn.clicked.connect(self.toggle_compact)
        h_lay.addWidget(self._compact_btn)

        self._font_minus_btn = QPushButton("A-")
        self._font_minus_btn.clicked.connect(lambda: self._adjust_font(-1))
        h_lay.addWidget(self._font_minus_btn)

        self._font_plus_btn = QPushButton("A+")
        self._font_plus_btn.clicked.connect(lambda: self._adjust_font(1))
        h_lay.addWidget(self._font_plus_btn)

        self._opacity_slider = QSlider(Qt.Orientation.Horizontal)
        self._opacity_slider.setRange(45, 100)
        self._opacity_slider.setValue(94)
        self._opacity_slider.setFixedWidth(44)
        self._opacity_slider.setToolTip("Overlay opacity")
        self._opacity_slider.valueChanged.connect(
            lambda v: self.setWindowOpacity(max(0.45, v / 100.0))
        )
        h_lay.addWidget(self._opacity_slider)

        self._hide_btn = QPushButton("✕")
        self._hide_btn.setToolTip("Hide overlay (Ctrl+Alt+O)")
        self._hide_btn.clicked.connect(self.hide)
        h_lay.addWidget(self._hide_btn)

        main_lay.addWidget(self._header)

        # --- Consent Banner (non-blocking) ---
        self._consent_bar = QFrame()
        self._consent_bar.setStyleSheet(
            "background: #EFECE4; border-bottom: 1px solid #E6E1D6; padding: 6px 10px;"
        )
        c_lay = QHBoxLayout(self._consent_bar)
        c_lay.setContentsMargins(10, 5, 10, 5)
        c_lay.setSpacing(6)
        c_lbl = QLabel("Tell participants you're recording.")
        c_lbl.setStyleSheet("font-size: 11px; color: #181816; font-weight: 600;")
        c_lay.addWidget(c_lbl)
        c_lay.addStretch()

        btn_copy = QPushButton("Copy script")
        btn_copy.setStyleSheet("background: #F2E7B8; color: #181816; border: 1px solid #262623; font-weight: 600; border-radius: 8px; padding: 4px 10px;")
        btn_copy.clicked.connect(self._on_copy_consent_script)
        c_lay.addWidget(btn_copy)

        btn_ack = QPushButton("Informed")
        btn_ack.setStyleSheet("background: #0F261C; color: #86C5A3; border: 1px solid #214536; font-weight: 600; border-radius: 8px; padding: 4px 10px;")
        btn_ack.clicked.connect(lambda: self._ack_consent("banner_ack"))
        c_lay.addWidget(btn_ack)

        btn_skip = QPushButton("Skip")
        btn_skip.setStyleSheet("background: #FFFFFF; color: #5E5B54; border: 1px solid #E6E1D6; border-radius: 8px; padding: 4px 10px;")
        btn_skip.clicked.connect(lambda: self._ack_consent("skipped"))
        c_lay.addWidget(btn_skip)

        self._consent_bar.hide()
        main_lay.addWidget(self._consent_bar)

        # --- Non-modal Toast Banner ---
        self._toast_bar = QFrame()
        self._toast_bar.setStyleSheet("background: #1E1F1D; padding: 3px 8px;")
        t_lay = QHBoxLayout(self._toast_bar)
        t_lay.setContentsMargins(8, 2, 8, 2)
        self._toast_label = QLabel("")
        self._toast_label.setStyleSheet("font-size: 11px; color: #FAF8F4;")
        t_lay.addWidget(self._toast_label)
        t_lay.addStretch()
        self._toast_record_btn = QPushButton("Record")
        self._toast_record_btn.setStyleSheet("background: #8EEB6B; color: #1E1F1D; font-weight: bold;")
        self._toast_record_btn.clicked.connect(self._on_auto_detect_record)
        self._toast_record_btn.hide()
        t_lay.addWidget(self._toast_record_btn)
        self._toast_bar.hide()
        main_lay.addWidget(self._toast_bar)

        # --- Transcript Body ---
        self._scroll = QScrollArea()
        self._scroll.setWidgetResizable(True)
        self._scroll.setStyleSheet("QScrollArea { border: none; background: transparent; }")
        self._scroll.verticalScrollBar().valueChanged.connect(self._on_scroll_changed)

        self._body = QWidget()
        self._body.setStyleSheet("background: transparent;")
        self._body_lay = QVBoxLayout(self._body)
        self._body_lay.setContentsMargins(10, 6, 10, 6)
        self._body_lay.setSpacing(6)
        self._body_lay.addStretch()
        self._scroll.setWidget(self._body)
        main_lay.addWidget(self._scroll, stretch=1)

        # Jump to live pill
        self._jump_btn = QPushButton("↓ Jump to live")
        self._jump_btn.setStyleSheet(
            "background: #1E1F1D; color: #FAF8F4; font-weight: bold; border-radius: 12px; padding: 4px 12px;"
        )
        self._jump_btn.clicked.connect(self._jump_to_live)
        self._jump_btn.hide()
        main_lay.addWidget(self._jump_btn, alignment=Qt.AlignmentFlag.AlignCenter)

        # --- Footer status ---
        self._footer_label = QLabel("Ready — press Ctrl+Alt+R to record")
        self._footer_label.setStyleSheet("font-size: 11px; color: #6E6F6A; padding: 0 10px;")
        main_lay.addWidget(self._footer_label)

    # --- Dragging via header ---
    def mousePressEvent(self, event):
        if event.button() == Qt.MouseButton.LeftButton and event.position().y() <= 40:
            self._drag_pos = event.globalPosition().toPoint() - self.frameGeometry().topLeft()
            event.accept()
        else:
            super().mousePressEvent(event)

    def mouseMoveEvent(self, event):
        if self._drag_pos is not None and event.buttons() & Qt.MouseButton.LeftButton:
            self.move(event.globalPosition().toPoint() - self._drag_pos)
            event.accept()
        else:
            super().mouseMoveEvent(event)

    def mouseReleaseEvent(self, event):
        self._drag_pos = None
        super().mouseReleaseEvent(event)

    # --- Public state & transcript API ---
    def set_offline(self, offline: bool):
        self._offline = offline
        if offline:
            self._offline_badge.setText("🔒 Offline")
            self._offline_badge.setStyleSheet(
                "background: #123524; color: #8EEB6B; border-radius: 8px; "
                "padding: 2px 7px; font-size: 10px; font-weight: bold;"
            )
        else:
            self._offline_badge.setText("🌐 Online")
            self._offline_badge.setStyleSheet(
                "background: #3A2E1A; color: #E8F838; border-radius: 8px; "
                "padding: 2px 7px; font-size: 10px; font-weight: bold;"
            )

    def set_recording_state(self, state: RecordingState, elapsed_s: float = 0.0):
        self._state = state
        if state == RecordingState.RECORDING:
            if not self._pulse_timer.isActive():
                self._pulse_timer.start()
            dot = "●" if self._pulse_on else "○"
            self._rec_label.setText(f"{dot} REC {_fmt_hhmmss(elapsed_s)}")
            self._rec_label.setStyleSheet("font-weight: bold; font-size: 12px; color: #FF6C4C;")
            self._pause_btn.setText("⏸")
            self._footer_label.setText("Listening…")
        elif state == RecordingState.PAUSED:
            self._pulse_timer.stop()
            self._rec_label.setText(f"⏸ PAUSED {_fmt_hhmmss(elapsed_s)}")
            self._rec_label.setStyleSheet("font-weight: bold; font-size: 12px; color: #D8CCF8;")
            self._pause_btn.setText("▶")
            self._footer_label.setText("Paused — mic released")
        else:
            self._pulse_timer.stop()
            self._rec_label.setText("○ IDLE 00:00:00")
            self._rec_label.setStyleSheet("font-weight: bold; font-size: 12px; color: #DCDCD6;")
            self._pause_btn.setText("⏸")
            self._footer_label.setText("Ready — press Ctrl+Alt+R to record")

    def _on_pulse(self):
        self._pulse_on = not self._pulse_on
        if self._state == RecordingState.RECORDING:
            txt = self._rec_label.text()
            if len(txt) > 1:
                dot = "●" if self._pulse_on else "○"
                self._rec_label.setText(dot + txt[1:])

    def update_levels(self, mic_rms: float | None = None, sys_rms: float | None = None):
        if mic_rms is not None:
            self._you_meter.setValue(min(100, int(mic_rms * 400)))
        if sys_rms is not None:
            self._rem_meter.setValue(min(100, int(sys_rms * 400)))

    def set_footer_status(self, text: str):
        self._footer_label.setText(text)

    def show_consent_banner(self):
        self._consent_bar.show()
        self._consent_timer.start(30000)

    def _hide_consent_banner(self):
        self._consent_bar.hide()

    def _on_copy_consent_script(self):
        cb = QApplication.clipboard()
        if cb:
            cb.setText(CONSENT_SCRIPT)
        self._ack_consent("script_copied")
        self.show_toast("Consent script copied to clipboard", duration_ms=2500)

    def _ack_consent(self, method: str):
        self._consent_timer.stop()
        self._consent_bar.hide()
        self.consent_action.emit(method)

    def show_toast(self, text: str, duration_ms: int = 3000, show_record_btn: bool = False):
        self._toast_label.setText(text)
        self._toast_record_btn.setVisible(show_record_btn)
        self._toast_bar.show()
        self._toast_timer.start(duration_ms)

    def _hide_toast(self):
        self._toast_bar.hide()
        self._toast_record_btn.hide()

    def _on_auto_detect_record(self):
        self._hide_toast()
        self.auto_detect_record_requested.emit()

    def clear_transcript(self):
        self._partial_labels.clear()
        self._last_final_speaker = None
        self._last_final_end_ms = -999999
        while self._body_lay.count() > 1:
            item = self._body_lay.takeAt(0)
            if item.widget():
                item.widget().deleteLater()

    def add_partial(self, channel: str, utt_id: int, t_start_ms: int, text: str):
        key = (channel, utt_id)
        label_name = "You" if channel == "you" else "Remote"
        color = "#123524" if channel == "you" else "#6E6F6A"
        html = (
            f"<span style='color:#FF6C4C;font-size:11px;font-family:Consolas,monospace;font-weight:bold;'>[{_fmt_mmss(t_start_ms)}]</span> "
            f"<span style='color:{color};font-weight:bold;'>{label_name}</span> "
            f"<span style='color:#6E6F6A;font-style:italic;'>{text}</span>"
        )
        if key in self._partial_labels:
            lbl = self._partial_labels[key]
            assert isinstance(lbl, QLabel)
            lbl.setText(html)
        else:
            lbl = QLabel(html)
            lbl.setWordWrap(True)
            lbl.setFont(QFont("Segoe UI", self._font_size))
            self._partial_labels[key] = lbl
            self._body_lay.insertWidget(self._body_lay.count() - 1, lbl)
        self._auto_scroll()

    def add_final(self, channel: str, utt_id: int, t_start_ms: int, t_end_ms: int, text: str):
        key = (channel, utt_id)
        overlap = (
            self._last_final_speaker is not None
            and self._last_final_speaker != channel
            and t_start_ms < self._last_final_end_ms
        )
        self._last_final_speaker = channel
        self._last_final_end_ms = max(self._last_final_end_ms, t_end_ms)

        is_bookmark = "★ bookmark" in text
        label_name = "You" if channel == "you" else "Remote"
        color = "#FF6C4C" if is_bookmark else ("#123524" if channel == "you" else "#6E6F6A")
        overlap_tag = " <span style='color:#FF6C4C;'>⇄</span>" if overlap else ""
        html = (
            f"<span style='color:#FF6C4C;font-size:11px;font-family:Consolas,monospace;font-weight:bold;'>[{_fmt_mmss(t_start_ms)}]</span> "
            f"<span style='color:{color};font-weight:bold;'>{label_name}</span>"
            f"{overlap_tag} "
            f"<span style='color:#1A1A1A;'>{text}</span>"
        )
        if key in self._partial_labels:
            lbl = self._partial_labels.pop(key)
            assert isinstance(lbl, QLabel)
            lbl.setText(html)
        else:
            lbl = QLabel(html)
            lbl.setWordWrap(True)
            lbl.setFont(QFont("Segoe UI", self._font_size))
            self._body_lay.insertWidget(self._body_lay.count() - 1, lbl)
        self._auto_scroll()

    def toggle_compact(self):
        self._compact = not self._compact
        if self._compact:
            self.resize(self.width(), 155)
            self.setWindowOpacity(0.75)
            self._compact_btn.setText("▴")
        else:
            self.resize(self.width(), 290)
            self.setWindowOpacity(max(0.45, self._opacity_slider.value() / 100.0))
            self._compact_btn.setText("▾")

    def toggle_click_through(self) -> bool:
        self._click_through = not self._click_through
        self._scroll.setAttribute(
            Qt.WidgetAttribute.WA_TransparentForMouseEvents, self._click_through
        )
        self.set_footer_status(
            "Click-through ON (Ctrl+Alt+O to restore)" if self._click_through else "Listening…"
        )
        return self._click_through

    def _adjust_font(self, delta: int):
        self._font_size = max(12, min(22, self._font_size + delta))
        f = QFont("Segoe UI", self._font_size)
        for i in range(self._body_lay.count() - 1):
            w = self._body_lay.itemAt(i).widget()
            if isinstance(w, QLabel):
                w.setFont(f)

    def _on_scroll_changed(self, value: int):
        sb = self._scroll.verticalScrollBar()
        at_bottom = value >= sb.maximum() - 12
        self._scroll_locked = not at_bottom
        self._jump_btn.setVisible(self._scroll_locked)

    def _auto_scroll(self):
        if not self._scroll_locked:
            QTimer.singleShot(10, self._jump_to_live)

    def _jump_to_live(self):
        self._scroll_locked = False
        self._jump_btn.hide()
        sb = self._scroll.verticalScrollBar()
        sb.setValue(sb.maximum())
