"""Animated curved waveform ribbon backdrop rendered softly behind transcript views."""
import math
from PyQt6.QtCore import Qt, QPointF, QRectF, QTimer
from PyQt6.QtGui import QColor, QFont, QPainter, QPainterPath, QPen
from PyQt6.QtWidgets import QGraphicsBlurEffect, QWidget


class TranscriptRibbonBackdrop(QWidget):
    """Draws the animated curved VaartaNotes ribbon with subtle blur in the background."""

    SAMPLE_TEXT = (
        "Pull up Tuesday's notes from Meera on this call  ·  "
        "Wait—phase two stays fixed fee, right?  ·  "
        "0 bytes sent, transcribed locally on this laptop  ·  "
        "Every call, every app, one transcript  ·  "
    )

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents, True)
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground, True)
        self._phase = 0.0
        self._bar_phase = 0.0

        blur = QGraphicsBlurEffect(self)
        blur.setBlurRadius(1.4)
        self.setGraphicsEffect(blur)

        self._timer = QTimer(self)
        self._timer.setInterval(33)  # ~30 FPS
        self._timer.timeout.connect(self._tick)
        self._timer.start()

    def _tick(self):
        self._phase = (self._phase + 0.85) % 900.0
        self._bar_phase += 0.14
        if self.isVisible():
            self.update()

    def _curve_y(self, x: float, w: float, h: float) -> float:
        cy = h * 0.56
        amp = min(38.0, h * 0.14)
        return cy + math.sin((x / max(1.0, w)) * math.pi * 1.65 - 0.4) * amp

    def paintEvent(self, event):
        w = float(self.width())
        h = float(self.height())
        if w < 40 or h < 40:
            return

        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        p.setOpacity(0.28)  # Subtle background presence so foreground transcript stays crisp

        mid_x = w * 0.5

        # Right-half jet-black curved ribbon
        ribbon_h = 26.0
        right_path = QPainterPath()
        steps = 40
        for i in range(steps + 1):
            x = mid_x + (w - mid_x) * (i / steps)
            y = self._curve_y(x, w, h) - ribbon_h / 2.0
            if i == 0:
                right_path.moveTo(x, y)
            else:
                right_path.lineTo(x, y)
        for i in range(steps, -1, -1):
            x = mid_x + (w - mid_x) * (i / steps)
            y = self._curve_y(x, w, h) + ribbon_h / 2.0
            right_path.lineTo(x, y)
        right_path.closeSubpath()

        p.setPen(Qt.PenStyle.NoPen)
        p.setBrush(QColor("#111110"))
        p.drawPath(right_path)

        # Scrolling text along both halves of the curve
        p.setFont(QFont("Inter", 10, QFont.Weight.Medium))
        stream = self.SAMPLE_TEXT * 4
        char_step = 8.2
        start_idx = int(self._phase / char_step) % len(self.SAMPLE_TEXT)
        x = - (self._phase % char_step)
        idx = start_idx
        while x < w + 20:
            ch = stream[idx % len(stream)]
            y = self._curve_y(x, w, h)
            y_next = self._curve_y(x + 4.0, w, h)
            angle = math.degrees(math.atan2(y_next - y, 4.0))

            p.save()
            p.translate(x, y)
            p.rotate(angle)
            p.setPen(QColor("#F7F5F0") if x >= mid_x else QColor("#8C887F"))
            p.drawText(QPointF(0, 4), ch)
            p.restore()

            x += char_step
            idx += 1

        # Center soundwave pill
        pill_w, pill_h = 84.0, 36.0
        pill_y = self._curve_y(mid_x, w, h) - pill_h / 2.0
        pill_rect = QRectF(mid_x - pill_w / 2.0, pill_y, pill_w, pill_h)
        p.setPen(QPen(QColor("#262623"), 1.5))
        p.setBrush(QColor("#FAF8F4"))
        p.drawRoundedRect(pill_rect, pill_h / 2.0, pill_h / 2.0)

        # Animated vertical soundwave bars inside the center pill
        p.setPen(QPen(QColor("#111110"), 2.0, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap))
        bar_count = 11
        bx0 = mid_x - (bar_count - 1) * 5.2 / 2.0
        cy_pill = pill_rect.center().y()
        for i in range(bar_count):
            bx = bx0 + i * 5.2
            amp = 3.0 + 7.5 * abs(math.sin(self._bar_phase + i * 0.65))
            p.drawLine(QPointF(bx, cy_pill - amp), QPointF(bx, cy_pill + amp))

        p.end()
