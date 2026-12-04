"""Privacy & Consent Control Dialog (05-PRIVACY-AND-CONSENT.md)."""
import os
from PyQt6.QtWidgets import (
    QCheckBox,
    QComboBox,
    QDialog,
    QHBoxLayout,
    QInputDialog,
    QLabel,
    QLineEdit,
    QMessageBox,
    QPushButton,
    QVBoxLayout,
)

from app.db.database import VinxaDatabase, get_vinxa_data_dir
from app.privacy.deletion import delete_all_data
from app.privacy.network_guard import NetworkGuard


class PrivacyDialog(QDialog):
    """Manage Offline Mode, Network Guard probe, Consent reminder, Retention, Delete All."""

    offline_changed = None

    def __init__(self, db: VinxaDatabase, guard: NetworkGuard, on_offline_changed=None, parent=None):
        super().__init__(parent)
        self.db = db
        self.guard = guard
        self._on_offline_changed = on_offline_changed
        self.setWindowTitle("Vinxa — Privacy & Consent")
        self.setMinimumWidth(520)
        self._setup_ui()

    def _setup_ui(self):
        lay = QVBoxLayout(self)
        lay.setContentsMargins(16, 16, 16, 16)
        lay.setSpacing(12)

        header_lbl = QLabel("Privacy & Consent")
        header_lbl.setStyleSheet(
            "font-family: 'Instrument Serif', Georgia, serif; font-size: 22px; font-weight: 600; color: #181816;"
        )
        lay.addWidget(header_lbl)

        self._offline_chk = QCheckBox("Offline Mode ON (block all outbound network requests)")
        self._offline_chk.setChecked(self.guard.offline_mode)
        self._offline_chk.toggled.connect(self._toggle_offline)
        lay.addWidget(self._offline_chk)

        self._counters_lbl = QLabel(
            f"Network requests blocked: {self.guard.blocked_requests} · "
            f"Bytes sent: {self.guard.bytes_sent} · Status: {self.guard.last_probe_result}"
        )
        self._counters_lbl.setStyleSheet("color: #123524; font-size: 12px; font-weight: 600;")
        lay.addWidget(self._counters_lbl)

        probe_btn = QPushButton("Verify No Egress (Probe)")
        probe_btn.clicked.connect(self._run_probe)
        lay.addWidget(probe_btn)

        self._consent_chk = QCheckBox("Show consent reminder banner when recording starts")
        self._consent_chk.setChecked(self.db.get_setting("consent_reminder", "1") == "1")
        self._consent_chk.toggled.connect(
            lambda v: self.db.set_setting("consent_reminder", "1" if v else "0")
        )
        lay.addWidget(self._consent_chk)

        ret_row = QHBoxLayout()
        ret_row.addWidget(QLabel("Auto-delete sessions older than:"))
        self._ret_combo = QComboBox()
        self._ret_combo.addItems(["Off", "7 days", "30 days", "90 days"])
        cur_ret = self.db.get_setting("retention_days", "0")
        idx_map = {"0": 0, "7": 1, "30": 2, "90": 3}
        self._ret_combo.setCurrentIndex(idx_map.get(cur_ret, 0))
        self._ret_combo.currentIndexChanged.connect(self._save_retention)
        ret_row.addWidget(self._ret_combo)
        lay.addLayout(ret_row)

        data_dir = str(get_vinxa_data_dir())
        dir_row = QHBoxLayout()
        dir_row.addWidget(QLabel(f"Local data folder: {data_dir}"))
        open_btn = QPushButton("Open folder")
        open_btn.clicked.connect(lambda: os.startfile(data_dir))
        dir_row.addWidget(open_btn)
        lay.addLayout(dir_row)

        del_btn = QPushButton("Delete ALL Data…")
        del_btn.setStyleSheet(
            "background-color: #FCEAE6; color: #C03D22; font-weight: 600; "
            "border: 1px solid #F2C6BC; border-radius: 8px; padding: 8px 12px;"
        )
        del_btn.clicked.connect(self._delete_all)
        lay.addWidget(del_btn)

        # Optional Gnani Vachana Cloud (Addon A-01/A-04, only active when Offline Mode is OFF)
        lay.addWidget(QLabel("<b>Optional Cloud: Gnani Vachana (Prisma v3.0 / Evon v3.5)</b>"))
        key_row = QHBoxLayout()
        key_row.addWidget(QLabel("API Key:"))
        self._gnani_key_edit = QLineEdit()
        self._gnani_key_edit.setEchoMode(QLineEdit.EchoMode.Password)
        self._gnani_key_edit.setPlaceholderText("vach_...")
        self._gnani_key_edit.setText(self.db.get_setting("gnani_api_key", "") or "")
        self._gnani_key_edit.textChanged.connect(
            lambda t: self.db.set_setting("gnani_api_key", t.strip())
        )
        key_row.addWidget(self._gnani_key_edit)
        lay.addLayout(key_row)

        self._gnani_llm_chk = QCheckBox("Use Gnani Evon v3.5 for AI Summaries (when Offline Mode is OFF)")
        self._gnani_llm_chk.setChecked(self.db.get_setting("gnani_llm_enabled", "0") == "1")
        self._gnani_llm_chk.toggled.connect(
            lambda v: self.db.set_setting("gnani_llm_enabled", "1" if v else "0")
        )
        lay.addWidget(self._gnani_llm_chk)

        close_btn = QPushButton("Close")
        close_btn.clicked.connect(self.accept)
        lay.addWidget(close_btn)

    def _toggle_offline(self, checked: bool):
        self.guard.set_offline_mode(checked)
        self.db.set_setting("offline_mode", "1" if checked else "0")
        if self._on_offline_changed:
            self._on_offline_changed(checked)

    def _run_probe(self):
        _, msg = self.guard.probe_egress()
        self._counters_lbl.setText(
            f"Network requests blocked: {self.guard.blocked_requests} · "
            f"Bytes sent: {self.guard.bytes_sent} · Status: {msg}"
        )

    def _save_retention(self, idx: int):
        days = ("0", "7", "30", "90")[idx]
        self.db.set_setting("retention_days", days)

    def _delete_all(self):
        text, ok = QInputDialog.getText(
            self,
            "Delete ALL VaartaNotes Data",
            "Type DELETE to permanently erase all audio, transcripts, and settings:",
        )
        if ok and text.strip() == "DELETE":
            delete_all_data(self.db, get_vinxa_data_dir())
            QMessageBox.information(
                self, "Deleted", "All VaartaNotes data has been permanently erased. Please restart VaartaNotes."
            )
            self.accept()
