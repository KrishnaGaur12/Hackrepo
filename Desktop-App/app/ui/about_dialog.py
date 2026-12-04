"""About VaartaNotes dialog."""

import webbrowser
from pathlib import Path
from PyQt6.QtCore import Qt
from PyQt6.QtGui import QPixmap
from PyQt6.QtWidgets import (
    QDialog, QVBoxLayout, QLabel, QPushButton, QHBoxLayout,
)

BMAC_URL = "https://buymeacoffee.com/obscureaintsecure"
VERSION = "1.0.0"


class AboutDialog(QDialog):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setWindowTitle("About VaartaNotes")
        self.setFixedSize(400, 320)
        self._setup_ui()

    def _setup_ui(self):
        layout = QVBoxLayout(self)
        layout.setSpacing(10)

        logo_path = Path(__file__).resolve().parent.parent.parent / "resources" / "vaartanotes_logo.png"
        if logo_path.exists():
            logo_lbl = QLabel()
            logo_lbl.setPixmap(
                QPixmap(str(logo_path)).scaled(64, 64, Qt.AspectRatioMode.KeepAspectRatio, Qt.TransformationMode.SmoothTransformation)
            )
            logo_lbl.setAlignment(Qt.AlignmentFlag.AlignCenter)
            layout.addWidget(logo_lbl)

        title = QLabel("VaartaNotes")
        title.setStyleSheet("font-family: 'EB Garamond', 'Georgia', serif; font-size: 24px; font-weight: bold; color: #1E1F1D;")
        title.setAlignment(Qt.AlignmentFlag.AlignCenter)
        layout.addWidget(title)

        version = QLabel(f"Version {VERSION}")
        version.setStyleSheet("font-size: 13px; color: #a6adc8;")
        version.setAlignment(Qt.AlignmentFlag.AlignCenter)
        layout.addWidget(version)

        desc = QLabel(
            "Every call, every app, one transcript.\n"
            "Local dual-channel recording, live transcription, and FTS5 search for Windows."
        )
        desc.setStyleSheet("font-size: 12px; color: #6E6F6A;")
        desc.setAlignment(Qt.AlignmentFlag.AlignCenter)
        desc.setWordWrap(True)
        layout.addWidget(desc)

        layout.addSpacing(8)

        bmac_btn = QPushButton("Buy Me a Coffee")
        bmac_btn.setStyleSheet(
            "QPushButton {"
            "  background-color: #f9e2af; color: #1e1e2e; font-weight: bold;"
            "  padding: 10px 20px; border-radius: 6px; font-size: 14px;"
            "}"
            "QPushButton:hover {"
            "  background-color: #f2d68a;"
            "}"
        )
        bmac_btn.setCursor(Qt.CursorShape.PointingHandCursor)
        bmac_btn.clicked.connect(lambda: webbrowser.open(BMAC_URL))

        btn_row = QHBoxLayout()
        btn_row.addStretch()
        btn_row.addWidget(bmac_btn)
        btn_row.addStretch()
        layout.addLayout(btn_row)

        layout.addStretch()

        close_btn = QPushButton("Close")
        close_btn.clicked.connect(self.accept)
        close_row = QHBoxLayout()
        close_row.addStretch()
        close_row.addWidget(close_btn)
        layout.addLayout(close_row)
