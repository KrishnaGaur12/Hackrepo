"""System tray icon for VaartaNotes (04-UI-UX-AND-TRAY-SPEC.md §2)."""
from app.recording.recorder import RecordingState

from pathlib import Path

from PyQt6.QtCore import pyqtSignal, QObject, Qt, QTimer
from PyQt6.QtGui import QAction, QColor, QFont, QIcon, QPainter, QPen, QPixmap
from PyQt6.QtWidgets import QMenu, QSystemTrayIcon


def format_tray_tooltip(state, elapsed_seconds, offline=True):
    """Build the tray icon tooltip for a given recording state and elapsed time."""
    if state == RecordingState.RECORDING:
        mode = "Offline" if offline else "Online"
        return f"Recording {_format_elapsed(elapsed_seconds)} · {mode}"
    if state == RecordingState.PAUSED:
        return f"Paused {_format_elapsed(elapsed_seconds)}"
    return "VaartaNotes: idle (Ctrl+Alt+R to record)"


def _format_elapsed(seconds):
    total = max(0, int(seconds))
    hours, rem = divmod(total, 3600)
    minutes, secs = divmod(rem, 60)
    return f"{hours:02d}:{minutes:02d}:{secs:02d}"


def tray_action_visibility(state):
    """Map of tray menu action visibility keyed by action name."""
    return {
        "record": state == RecordingState.IDLE,
        "pause": state == RecordingState.RECORDING,
        "resume": state == RecordingState.PAUSED,
        "stop": state in (RecordingState.RECORDING, RecordingState.PAUSED),
    }


def resolve_overlay(has_success, has_error):
    """Overlay color for pending notifications. Errors win over successes."""
    if has_error:
        return "red"
    if has_success:
        return "green"
    return None


_ICON_PATH = Path(__file__).parent.parent.parent / "resources" / "vaartanotes.ico"
_LOGO_PNG_PATH = Path(__file__).parent.parent.parent / "resources" / "vaartanotes_logo.png"

_DOT_COLORS = {
    "green": QColor("#a6e3a1"),
    "red": QColor("#f38ba8"),
    "amber": QColor("#f9e2af"),
}


def make_vinxa_icon(state: RecordingState = RecordingState.IDLE, pulse_on: bool = True) -> QIcon:
    """Render crisp 64x64 VaartaNotes logo icon with state badge (red pulsing rec, amber pause)."""
    size = 64
    canvas = QPixmap(size, size)
    canvas.fill(Qt.GlobalColor.transparent)
    painter = QPainter(canvas)
    painter.setRenderHint(QPainter.RenderHint.Antialiasing)

    if _LOGO_PNG_PATH.exists():
        logo_pm = QPixmap(str(_LOGO_PNG_PATH)).scaled(
            size - 4, size - 4,
            Qt.AspectRatioMode.KeepAspectRatio,
            Qt.TransformationMode.SmoothTransformation,
        )
        painter.drawPixmap(2, 2, logo_pm)
    else:
        bg = QColor("#1E1F1D")
        painter.setPen(QPen(QColor("#6c7086"), 3))
        painter.setBrush(bg)
        painter.drawRoundedRect(3, 3, size - 6, size - 6, 14, 14)
        painter.setPen(QColor("#FAF8F4"))
        painter.setFont(QFont("Segoe UI", 30, QFont.Weight.Bold))
        painter.drawText(0, 0, size, size, Qt.AlignmentFlag.AlignCenter, "V")

    # Status indicator dot/glyph in corner
    if state == RecordingState.RECORDING and pulse_on:
        painter.setPen(QPen(QColor("#11111b"), 2))
        painter.setBrush(QColor("#FF6C4C"))
        painter.drawEllipse(size - 22, 4, 18, 18)
    elif state == RecordingState.PAUSED:
        painter.setPen(Qt.PenStyle.NoPen)
        painter.setBrush(QColor("#D8CCF8"))
        painter.drawRect(size - 20, 6, 5, 14)
        painter.drawRect(size - 12, 6, 5, 14)

    painter.end()
    return QIcon(canvas)


class TrayIcon(QObject):
    """System tray icon wrapper for VaartaNotes."""

    show_requested = pyqtSignal()
    toggle_overlay_requested = pyqtSignal()
    record_requested = pyqtSignal()
    pause_requested = pyqtSignal()
    resume_requested = pyqtSignal()
    stop_requested = pyqtSignal()
    offline_toggled = pyqtSignal(bool)
    privacy_requested = pyqtSignal()
    settings_requested = pyqtSignal()
    quit_requested = pyqtSignal()

    def __init__(self, parent=None):
        super().__init__(parent)
        self._base_icon = make_vinxa_icon(RecordingState.IDLE)
        self._current_overlay = None
        self._state = RecordingState.IDLE
        self._offline = True
        self._pulse_on = True

        self._pulse_timer = QTimer(self)
        self._pulse_timer.setInterval(500)
        self._pulse_timer.timeout.connect(self._on_pulse)

        self._tray = QSystemTrayIcon(self._base_icon, parent)
        self._tray.setToolTip("VaartaNotes: idle (Ctrl+Alt+R to record)")
        self._tray.activated.connect(self._on_activated)

        self._menu = QMenu()
        self._action_record = QAction("● Start recording (Ctrl+Alt+R)", self._menu)
        self._action_record.triggered.connect(self.record_requested)
        self._action_pause = QAction("⏸ Pause (Ctrl+Alt+P)", self._menu)
        self._action_pause.triggered.connect(self.pause_requested)
        self._action_resume = QAction("▶ Resume (Ctrl+Alt+P)", self._menu)
        self._action_resume.triggered.connect(self.resume_requested)
        self._action_stop = QAction("■ Stop and save (Ctrl+Alt+S)", self._menu)
        self._action_stop.triggered.connect(self.stop_requested)
        for a in (self._action_record, self._action_pause, self._action_resume, self._action_stop):
            self._menu.addAction(a)

        self._menu.addSeparator()
        self._action_overlay = QAction("Show / hide live transcript (Ctrl+Alt+O)", self._menu)
        self._action_overlay.triggered.connect(self.toggle_overlay_requested)
        self._menu.addAction(self._action_overlay)

        self._action_show = QAction("Open library (Ctrl+Alt+L)", self._menu)
        self._action_show.triggered.connect(self.show_requested)
        self._menu.addAction(self._action_show)

        self._menu.addSeparator()
        self._action_offline = QAction("Offline mode (network blocked)", self._menu)
        self._action_offline.setCheckable(True)
        self._action_offline.setChecked(True)
        self._action_offline.toggled.connect(self.offline_toggled)
        self._menu.addAction(self._action_offline)

        self._menu.addSeparator()
        self._action_privacy = QAction("Privacy & consent…", self._menu)
        self._action_privacy.triggered.connect(self.privacy_requested)
        self._menu.addAction(self._action_privacy)

        self._action_settings = QAction("Settings…", self._menu)
        self._action_settings.triggered.connect(self.settings_requested)
        self._menu.addAction(self._action_settings)

        self._action_quit = QAction("Quit VaartaNotes", self._menu)
        self._action_quit.triggered.connect(self.quit_requested)
        self._menu.addAction(self._action_quit)

        self._tray.setContextMenu(self._menu)
        self.set_state(RecordingState.IDLE, 0)

    def is_supported(self):
        return QSystemTrayIcon.isSystemTrayAvailable()

    def show(self):
        self._tray.show()

    def hide(self):
        self._tray.hide()

    def set_offline(self, offline: bool):
        self._offline = bool(offline)
        self._action_offline.blockSignals(True)
        self._action_offline.setChecked(self._offline)
        self._action_offline.blockSignals(False)

    def set_state(self, state, elapsed_seconds):
        """Update icon, tooltip, and menu visibility for the current recording state."""
        prev_state = self._state
        self._state = state
        self._tray.setToolTip(format_tray_tooltip(state, elapsed_seconds, self._offline))
        vis = tray_action_visibility(state)
        self._action_record.setVisible(vis["record"])
        self._action_pause.setVisible(vis["pause"])
        self._action_resume.setVisible(vis["resume"])
        self._action_stop.setVisible(vis["stop"])
        self._action_offline.setEnabled(state == RecordingState.IDLE)

        if state == RecordingState.RECORDING:
            if not self._pulse_timer.isActive():
                self._pulse_timer.start()
        else:
            self._pulse_timer.stop()

        if state != prev_state or state != RecordingState.RECORDING:
            self._tray.setIcon(make_vinxa_icon(state, True))

    def _on_pulse(self):
        self._pulse_on = not self._pulse_on
        if self._state == RecordingState.RECORDING:
            self._tray.setIcon(make_vinxa_icon(RecordingState.RECORDING, self._pulse_on))

    def set_overlay(self, color):
        """Apply an overlay dot. color in {None, 'green', 'red'}."""
        if color == self._current_overlay:
            return
        self._current_overlay = color
        if self._state == RecordingState.IDLE:
            if color is None:
                self._tray.setIcon(make_vinxa_icon(RecordingState.IDLE))
            else:
                self._tray.setIcon(self._compose_icon_with_dot(_DOT_COLORS[color]))

    def show_hint_balloon(self):
        """One-time welcome balloon shown on first tray hide."""
        self._tray.showMessage(
            "VaartaNotes is running in the tray",
            "Press Ctrl+Alt+R anywhere to record, or right-click the tray icon.",
            QSystemTrayIcon.MessageIcon.Information,
            4000,
        )

    def _on_activated(self, reason):
        if reason == QSystemTrayIcon.ActivationReason.Trigger:
            self.toggle_overlay_requested.emit()
        elif reason == QSystemTrayIcon.ActivationReason.DoubleClick:
            self.show_requested.emit()

    def _compose_icon_with_dot(self, color):
        """Return a QIcon with a colored dot overlaid on the base icon."""
        size = 64
        pixmap = self._base_icon.pixmap(size, size)
        canvas = QPixmap(pixmap)
        painter = QPainter(canvas)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing)
        diameter = int(size * 0.36)
        margin = 2
        x = size - diameter - margin
        y = size - diameter - margin
        painter.setPen(QPen(QColor("#1e1e2e"), 1))
        painter.setBrush(color)
        painter.drawEllipse(x, y, diameter, diameter)
        painter.end()
        return QIcon(canvas)
