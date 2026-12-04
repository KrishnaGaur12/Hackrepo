"""Meet Connectors, Team Members Roster & Autonomous Meeting Agent UI Tab."""
import os
from PyQt6.QtCore import Qt, pyqtSignal
from PyQt6.QtGui import QPixmap
from PyQt6.QtWidgets import (
    QApplication,
    QCheckBox,
    QComboBox,
    QFrame,
    QHBoxLayout,
    QInputDialog,
    QLabel,
    QLineEdit,
    QListWidget,
    QMessageBox,
    QPushButton,
    QSplitter,
    QTextBrowser,
    QVBoxLayout,
    QWidget,
)

from app.addons.meet_agent import (
    TeamMember,
    detect_meeting_platform_from_url,
    get_open_meeting_windows,
    join_meeting_url,
    load_team_members,
    parse_team_members_text,
    run_autonomous_agent_pipeline,
    save_team_members,
)
from app.addons.mom_generator import MEETING_TYPES
from app.addons.qr_share import LocalShareServer
from app.db.database import VinxaDatabase
from app.privacy.network_guard import NetworkGuard, OfflineBlockedError


class MeetAgentTab(QWidget):
    """Connect Google Meet / Zoom / Teams, manage Team Members, and run the AI Agent."""

    start_recording_requested = pyqtSignal()

    def __init__(self, db: VinxaDatabase, guard: NetworkGuard, parent=None):
        super().__init__(parent)
        self.db = db
        self.guard = guard
        self._share_server = LocalShareServer()
        self._last_qr_bytes: bytes | None = None
        self._setup_ui()
        self.refresh_team_list()
        self.refresh_sessions_combo()
        self.scan_active_meetings()

    def _setup_ui(self):
        root = QVBoxLayout(self)
        root.setContentsMargins(10, 10, 10, 10)
        root.setSpacing(10)

        # --- Section 1: Meeting App Connectors (Google Meet, Zoom, Teams) ---
        conn_card = QFrame()
        conn_card.setStyleSheet(
            "QFrame { background: #F4F3EF; border: 1px solid rgba(26,26,26,0.08); border-radius: 14px; padding: 8px; }"
        )
        c_lay = QVBoxLayout(conn_card)
        c_title = QLabel("Meeting App Connectors (Google Meet · Zoom · Microsoft Teams · Webex)")
        c_title.setStyleSheet("font-family: 'EB Garamond', 'Georgia', serif; font-size: 15px; font-weight: 600; border: none;")
        c_lay.addWidget(c_title)

        url_row = QHBoxLayout()
        self._url_edit = QLineEdit()
        self._url_edit.setPlaceholderText("Paste Google Meet / Zoom / Teams URL to join & auto-record…")
        url_row.addWidget(self._url_edit, stretch=1)

        self._auto_rec_chk = QCheckBox("Auto-start recording on join")
        self._auto_rec_chk.setChecked(True)
        url_row.addWidget(self._auto_rec_chk)

        join_btn = QPushButton("Join & Record")
        join_btn.setStyleSheet("background-color: #FF6C4C; color: #FFFFFF; font-weight: 600; border: none;")
        join_btn.clicked.connect(self._on_join_meeting)
        url_row.addWidget(join_btn)

        scan_btn = QPushButton("Scan Open Calls")
        scan_btn.clicked.connect(self.scan_active_meetings)
        url_row.addWidget(scan_btn)
        c_lay.addLayout(url_row)

        self._detected_lbl = QLabel("Active calls: scanning…")
        self._detected_lbl.setStyleSheet("color: #123524; font-size: 12px; border: none;")
        c_lay.addWidget(self._detected_lbl)
        root.addWidget(conn_card)

        # --- Splitter: Left = Team Members Roster | Right = Autonomous Agent Runner ---
        splitter = QSplitter(Qt.Orientation.Horizontal)
        root.addWidget(splitter, stretch=1)

        # Left: Team Members
        team_box = QWidget()
        t_lay = QVBoxLayout(team_box)
        t_lay.setContentsMargins(0, 0, 6, 0)
        t_hdr = QLabel("Team Members Roster")
        t_hdr.setStyleSheet("font-family: 'EB Garamond', 'Georgia', serif; font-size: 15px; font-weight: 600;")
        t_lay.addWidget(t_hdr)

        self._team_list = QListWidget()
        t_lay.addWidget(self._team_list, stretch=1)

        t_btns = QHBoxLayout()
        add_btn = QPushButton("+ Add Member")
        add_btn.clicked.connect(self._add_member)
        imp_btn = QPushButton("Paste / Import")
        imp_btn.clicked.connect(self._import_members)
        rem_btn = QPushButton("Remove")
        rem_btn.clicked.connect(self._remove_member)
        t_btns.addWidget(add_btn)
        t_btns.addWidget(imp_btn)
        t_btns.addWidget(rem_btn)
        t_lay.addLayout(t_btns)
        splitter.addWidget(team_box)

        # Right: Autonomous Agent Pipeline
        agent_box = QWidget()
        a_lay = QVBoxLayout(agent_box)
        a_lay.setContentsMargins(6, 0, 0, 0)
        a_hdr = QLabel("Autonomous Meeting Agent")
        a_hdr.setStyleSheet("font-family: 'EB Garamond', 'Georgia', serif; font-size: 15px; font-weight: 600;")
        a_lay.addWidget(a_hdr)

        cfg_row = QHBoxLayout()
        cfg_row.addWidget(QLabel("Session:"))
        self._sess_combo = QComboBox()
        cfg_row.addWidget(self._sess_combo, stretch=1)
        cfg_row.addWidget(QLabel("Type:"))
        self._mtype_combo = QComboBox()
        self._mtype_combo.addItems(MEETING_TYPES)
        cfg_row.addWidget(self._mtype_combo)
        a_lay.addLayout(cfg_row)

        run_row = QHBoxLayout()
        run_btn = QPushButton("Run Full Agent Pipeline (MOM + PDF + QR + Team Sync)")
        run_btn.setStyleSheet(
            "background-color: #123524; color: #8EEB6B; font-weight: 600; border: none; padding: 8px 16px;"
        )
        run_btn.clicked.connect(self._run_agent)
        run_row.addWidget(run_btn)
        a_lay.addLayout(run_row)

        out_row = QHBoxLayout()
        self._agent_log = QTextBrowser()
        self._agent_log.setPlaceholderText("Agent execution summary, PDF path, and share links appear here…")
        out_row.addWidget(self._agent_log, stretch=1)

        self._qr_preview = QLabel("QR Preview")
        self._qr_preview.setFixedSize(180, 180)
        self._qr_preview.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self._qr_preview.setStyleSheet(
            "background: #FAF8F4; border: 1px solid #DCDCD6; border-radius: 12px; color: #6E6F6A;"
        )
        out_row.addWidget(self._qr_preview)
        a_lay.addLayout(out_row, stretch=1)

        splitter.addWidget(agent_box)
        splitter.setSizes([360, 620])

    def scan_active_meetings(self):
        wins = get_open_meeting_windows()
        if wins:
            summary = " · ".join(f"{w['platform']} ({w['title'][:35]})" for w in wins[:3])
            self._detected_lbl.setText(f"Active calls detected: {summary}")
        else:
            self._detected_lbl.setText("No active Meet / Zoom / Teams window detected right now.")

    def _on_join_meeting(self):
        url = self._url_edit.text().strip()
        if not url:
            QMessageBox.information(self, "Meeting URL", "Paste a Google Meet, Zoom, or Teams link first.")
            return
        platform = detect_meeting_platform_from_url(url)
        try:
            join_meeting_url(url, self.guard, allow_override=False)
        except OfflineBlockedError:
            ans = QMessageBox.question(
                self,
                "Offline Mode is ON",
                f"Open {platform} link in your browser anyway?",
                QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
                QMessageBox.StandardButton.Yes,
            )
            if ans != QMessageBox.StandardButton.Yes:
                return
            join_meeting_url(url, self.guard, allow_override=True)

        if self._auto_rec_chk.isChecked():
            self.start_recording_requested.emit()

    def refresh_team_list(self):
        self._team_list.clear()
        for m in load_team_members(self.db):
            details = " · ".join(x for x in (m.role, m.email, m.phone) if x)
            self._team_list.addItem(f"{m.name}\n{details}")

    def _add_member(self):
        name, ok = QInputDialog.getText(self, "Add Team Member", "Full Name:")
        if not ok or not name.strip():
            return
        role, _ = QInputDialog.getText(self, "Role", "Role (e.g. PM, Engineer, Client):", text="Member")
        email, _ = QInputDialog.getText(self, "Email", "Email (optional):")
        phone, _ = QInputDialog.getText(self, "WhatsApp Phone", "Phone with country code (optional):")
        members = load_team_members(self.db)
        members.append(TeamMember(name=name.strip(), role=role.strip() or "Member", email=email.strip(), phone=phone.strip()))
        save_team_members(self.db, members)
        self.refresh_team_list()

    def _import_members(self):
        raw, ok = QInputDialog.getMultiLineText(
            self,
            "Paste Team Members",
            "One per line (Name, Role, Email, Phone):",
            "Priya, Lead, priya@acme.com, 919876543210",
        )
        if ok and raw.strip():
            parsed = parse_team_members_text(raw)
            members = load_team_members(self.db) + parsed
            save_team_members(self.db, members)
            self.refresh_team_list()

    def _remove_member(self):
        row = self._team_list.currentRow()
        if row < 0:
            return
        members = load_team_members(self.db)
        if row < len(members):
            members.pop(row)
            save_team_members(self.db, members)
            self.refresh_team_list()

    def refresh_sessions_combo(self):
        self._sess_combo.clear()
        for s in self.db.list_sessions(limit=50):
            self._sess_combo.addItem(s.get("title") or s["id"], s["id"])

    def _run_agent(self):
        sid = self._sess_combo.currentData()
        if not sid:
            QMessageBox.information(self, "No Session", "Record or seed a meeting session first.")
            return
        mtype = self._mtype_combo.currentText()
        res = run_autonomous_agent_pipeline(
            self.db,
            session_id=sid,
            meeting_type=mtype,
            guard=self.guard,
            share_server=self._share_server,
        )
        pix = QPixmap(res["qr_path"])
        if not pix.isNull():
            self._qr_preview.setPixmap(pix.scaled(170, 170, Qt.AspectRatioMode.KeepAspectRatio))

        self._agent_log.setPlainText(
            f"Agent Completed ({mtype})\n"
            f"• Team Members Notified: {res['members_count']}\n"
            f"• PDF Saved: {res['pdf_path']}\n"
            f"• QR Share URL: {res['share_url']}\n"
            f"• CRM Outbox: {res['crm_log']}\n\n"
            f"--- Generated MOM ---\n{res['mom']}"
        )
        QApplication.clipboard().setText(res["share_url"])
