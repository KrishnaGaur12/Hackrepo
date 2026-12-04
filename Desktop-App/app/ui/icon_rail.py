"""64px floating jet-black icon rail + Audio & Recording Popover Drawer for VaartaNotes."""
import math
from PyQt6.QtCore import Qt, QPoint, QRectF, QTimer, pyqtSignal
from PyQt6.QtGui import QColor, QIcon, QPainter, QPainterPath, QPen, QPixmap
from PyQt6.QtWidgets import (
    QFrame,
    QPushButton,
    QVBoxLayout,
    QWidget,
)

from app.recording.recorder import RecordingState


def _draw_rail_icon(kind: str, active: bool = False) -> QIcon:
    """Render crisp 42x42 icon matching the editorial SVG rail design."""
    size = 42
    pm = QPixmap(size, size)
    pm.fill(Qt.GlobalColor.transparent)
    p = QPainter(pm)
    p.setRenderHint(QPainter.RenderHint.Antialiasing)

    if active:
        # 42x42 terracotta-orange circle with crisp 2px #FAF8F4 outer ring
        p.setPen(QPen(QColor("#FAF8F4"), 2))
        p.setBrush(QColor("#D9532F"))
        p.drawEllipse(2, 2, size - 4, size - 4)
        stroke = QColor("#111110")
    else:
        stroke = QColor("#8DA096")

    pen = QPen(stroke, 1.8, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap, Qt.PenJoinStyle.RoundJoin)
    p.setPen(pen)
    p.setBrush(Qt.BrushStyle.NoBrush)

    # Map 24x24 viewBox into centered 20x20 area (offset 11, 11)
    def sc(x, y):
        return 11.0 + (x / 24.0) * 20.0, 11.0 + (y / 24.0) * 20.0

    if kind == "overview":
        path = QPainterPath()
        x0, y0 = sc(3, 10.5)
        path.moveTo(x0, y0)
        for px, py in ((12, 3), (21, 10.5), (21, 21), (15, 21), (15, 15), (9, 15), (9, 21), (3, 21)):
            path.lineTo(*sc(px, py))
        path.closeSubpath()
        p.drawPath(path)
    elif kind == "live":
        cx, cy = sc(12, 12)
        p.drawEllipse(QPoint(int(cx), int(cy)), 2, 2)
        for r in (5, 8.5):
            rect = QRectF(cx - r, cy - r, r * 2, r * 2)
            p.drawArc(rect, -45 * 16, 90 * 16)
            p.drawArc(rect, 135 * 16, 90 * 16)
    elif kind == "library":
        path = QPainterPath()
        path.moveTo(*sc(3, 6))
        for px, py in ((9, 6), (11, 8), (21, 8), (21, 19), (3, 19)):
            path.lineTo(*sc(px, py))
        path.closeSubpath()
        p.drawPath(path)
    elif kind == "audio":
        rx, ry = sc(9, 2)
        rw, rh = (6 / 24.0) * 20.0, (12 / 24.0) * 20.0
        p.drawRoundedRect(QRectF(rx, ry, rw, rh), 2.5, 2.5)
        ax, ay = sc(5, 4)
        aw, ah = (14 / 24.0) * 20.0, (12 / 24.0) * 20.0
        p.drawArc(QRectF(ax, ay, aw, ah), 180 * 16, 180 * 16)
        p.drawLine(int(sc(12, 16)[0]), int(sc(12, 16)[1]), int(sc(12, 21)[0]), int(sc(12, 21)[1]))
        p.drawLine(int(sc(8, 21)[0]), int(sc(8, 21)[1]), int(sc(16, 21)[0]), int(sc(16, 21)[1]))
    elif kind == "settings":
        cx, cy = sc(12, 12)
        p.drawEllipse(QPoint(int(cx), int(cy)), 3, 3)
        p.drawEllipse(QPoint(int(cx), int(cy)), 7, 7)
        for deg in range(0, 360, 45):
            import math
            rad = math.radians(deg)
            p.drawLine(
                int(cx + math.cos(rad) * 7),
                int(cy + math.sin(rad) * 7),
                int(cx + math.cos(rad) * 9),
                int(cy + math.sin(rad) * 9),
            )
    elif kind == "addons":
        for dy in (0, 5, 10):
            path = QPainterPath()
            path.moveTo(*sc(12, 3 + dy))
            path.lineTo(*sc(21, 7.5 + dy))
            path.lineTo(*sc(12, 12 + dy))
            path.lineTo(*sc(3, 7.5 + dy))
            if dy == 0:
                path.closeSubpath()
            p.drawPath(path)

    p.end()
    return QIcon(pm)


def _draw_brand_badge(state: RecordingState = RecordingState.IDLE) -> QIcon:
    """38x38 #F5F3EE rounded square with dark vertical soundwave + bottom-right status dot."""
    size = 42
    pm = QPixmap(size, size)
    pm.fill(Qt.GlobalColor.transparent)
    p = QPainter(pm)
    p.setRenderHint(QPainter.RenderHint.Antialiasing)

    p.setPen(Qt.PenStyle.NoPen)
    p.setBrush(QColor("#F5F3EE"))
    p.drawRoundedRect(2, 2, 36, 36, 10, 10)

    # Vertical soundwave bars
    p.setPen(QPen(QColor("#111110"), 2.2, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap))
    bars = [(9, 16, 24), (14, 12, 28), (19, 8, 32), (24, 13, 27), (29, 17, 23)]
    for x, y1, y2 in bars:
        p.drawLine(x, y1, x, y2)

    # Bottom-right live status dot
    dot_color = (
        QColor("#D9532F")
        if state == RecordingState.RECORDING
        else (QColor("#D99B38") if state == RecordingState.PAUSED else QColor("#86C5A3"))
    )
    p.setPen(QPen(QColor("#111110"), 2))
    p.setBrush(dot_color)
    p.drawEllipse(29, 29, 11, 11)
    p.end()
    return QIcon(pm)


class AudioPopover(QFrame):
    """Floating Audio & Recording Popover Drawer anchored next to the 64px icon rail."""

    def __init__(self, parent=None):
        super().__init__(parent, Qt.WindowType.Popup | Qt.WindowType.FramelessWindowHint)
        self.setObjectName("audioPopover")
        self.setFixedWidth(290)
        self.setStyleSheet(
            """
            QFrame#audioPopover {
                background-color: #111110;
                color: #F7F5F0;
                border: 1px solid #262623;
                border-radius: 16px;
                padding: 8px;
            }
            QFrame#audioPopover QLabel { color: #F7F5F0; }
            """
        )
        self._lay = QVBoxLayout(self)
        self._lay.setContentsMargins(10, 10, 10, 10)
        self._lay.setSpacing(8)

    def add_widget(self, w: QWidget):
        self._lay.addWidget(w)


class _RailBarcodeWave(QWidget):
    """Animated vertical barcode-style equalizer bars at the bottom of the left rail."""

    _BAR_SPEC = (
        (1.4, 0.90, 0.0),
        (2.4, 0.58, 0.7),
        (1.2, 0.68, 1.4),
        (1.8, 0.84, 2.1),
        (1.2, 0.62, 2.8),
        (1.0, 0.52, 3.5),
        (2.4, 0.92, 4.2),
        (1.4, 0.74, 4.9),
        (1.4, 0.60, 5.6),
        (1.2, 0.54, 6.3),
        (1.4, 0.64, 7.0),
        (2.2, 0.80, 7.7),
        (1.4, 0.82, 8.4),
        (1.0, 0.48, 9.1),
        (2.0, 0.64, 9.8),
    )

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setFixedSize(46, 28)
        self.setToolTip("Live Audio Pulse")
        self._phase = 0.0
        self._state = RecordingState.IDLE
        self._timer = QTimer(self)
        self._timer.setInterval(55)
        self._timer.timeout.connect(self._tick)
        self._timer.start()

    def set_recording_state(self, state: RecordingState):
        self._state = state

    def _tick(self):
        step = 0.24 if self._state == RecordingState.RECORDING else 0.09
        self._phase = (self._phase + step) % (math.tau * 4)
        self.update()

    def paintEvent(self, event):
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)

        card = QRectF(0.5, 0.5, self.width() - 1.0, self.height() - 1.0)
        p.setPen(QPen(QColor("#262623"), 1.0))
        p.setBrush(QColor("#FAF8F4"))
        p.drawRoundedRect(card, 8.0, 8.0)

        p.setPen(Qt.PenStyle.NoPen)
        p.setBrush(QColor("#181816"))

        baseline_y = self.height() - 5.0
        max_h = self.height() - 10.0
        x = 5.5
        amp = 0.34 if self._state == RecordingState.RECORDING else 0.18
        for width, base_ratio, offset in self._BAR_SPEC:
            wave = 0.5 + 0.5 * math.sin(self._phase + offset)
            ratio = max(0.24, min(1.0, base_ratio - amp * 0.5 + amp * wave))
            h = max_h * ratio
            p.drawRect(QRectF(x, baseline_y - h, width, h))
            x += width + 1.0
        p.end()


class IconRail(QFrame):
    """Sleek 64px floating jet-black icon rail matching VaartaNotes editorial design."""

    view_selected = pyqtSignal(str)  # 'overview' | 'live' | 'library' | 'audio' | 'settings' | 'addons'
    brand_clicked = pyqtSignal()

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setObjectName("iconRail")
        self.setFixedWidth(64)
        self.setStyleSheet(
            """
            QFrame#iconRail {
                background-color: #111110;
                border-radius: 18px;
                border: 1px solid #262623;
            }
            QPushButton#railBrandBtn {
                background-color: transparent;
                border: none;
                padding: 0px;
                min-height: 42px;
            }
            QPushButton[rail="true"] {
                background-color: transparent;
                border: none;
                border-radius: 21px;
                min-width: 42px;
                max-width: 42px;
                min-height: 42px;
                max-height: 42px;
                padding: 0px;
            }
            QPushButton[rail="true"]:hover {
                background-color: rgba(255, 255, 255, 0.10);
            }
            QPushButton[rail="true"]:pressed {
                background-color: rgba(217, 83, 47, 0.25);
            }
            """
        )

        lay = QVBoxLayout(self)
        lay.setContentsMargins(0, 16, 0, 16)
        lay.setSpacing(14)
        lay.setAlignment(Qt.AlignmentFlag.AlignHCenter | Qt.AlignmentFlag.AlignTop)

        self._brand_btn = QPushButton()
        self._brand_btn.setObjectName("railBrandBtn")
        self._brand_btn.setFixedSize(42, 42)
        self._brand_btn.setToolTip("VaartaNotes · Click for Recording Controls")
        self._brand_btn.setIcon(_draw_brand_badge(RecordingState.IDLE))
        self._brand_btn.setIconSize(self._brand_btn.size())
        self._brand_btn.clicked.connect(self.brand_clicked)
        lay.addWidget(self._brand_btn, alignment=Qt.AlignmentFlag.AlignHCenter)

        lay.addSpacing(4)

        self._buttons: dict[str, QPushButton] = {}
        items = [
            ("overview", "Overview & Library"),
            ("live", "Live Transcript"),
            ("library", "Recordings & Library"),
            ("audio", "Recording, VU Meters & Mic Gain"),
            ("settings", "Settings"),
            ("addons", "Meet Connectors & Agent"),
        ]
        for key, tip in items:
            btn = QPushButton()
            btn.setProperty("rail", "true")
            btn.setCursor(Qt.CursorShape.PointingHandCursor)
            btn.setFixedSize(42, 42)
            btn.setToolTip(tip)
            btn.setIcon(_draw_rail_icon(key, active=(key == "overview")))
            btn.setIconSize(btn.size())
            btn.clicked.connect(lambda _, k=key: self._on_btn_clicked(k))
            lay.addWidget(btn, alignment=Qt.AlignmentFlag.AlignHCenter)
            self._buttons[key] = btn

        lay.addStretch(1)

        self._wave_anim = _RailBarcodeWave(self)
        lay.addWidget(self._wave_anim, alignment=Qt.AlignmentFlag.AlignHCenter)

        self._active_key = "overview"

    def _on_btn_clicked(self, key: str):
        if key != "audio":
            self.set_active(key)
        self.view_selected.emit(key)

    def set_active(self, active_key: str):
        self._active_key = active_key
        for k, btn in self._buttons.items():
            btn.setIcon(_draw_rail_icon(k, active=(k == active_key)))

    def set_recording_state(self, state: RecordingState):
        self._brand_btn.setIcon(_draw_brand_badge(state))
        self._wave_anim.set_recording_state(state)
