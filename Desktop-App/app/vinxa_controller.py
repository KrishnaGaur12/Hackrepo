"""Vinxa Desktop Orchestrator: ties Recorder, Live VAD/STT, SQLite FTS5, Overlay, Tray & Hotkeys."""
import logging
import time
from datetime import datetime
from pathlib import Path
import numpy as np

from PyQt6.QtCore import QObject, QTimer, pyqtSignal

from app.addons.registry import detect_active_meeting
from app.audio.stereo_wav import StereoWavWriter
from app.audio.vad_chunker import ChannelVadChunker
from app.db.database import VinxaDatabase, get_vinxa_data_dir
from app.privacy.deletion import auto_delete_expired
from app.privacy.network_guard import NetworkGuard
from app.recording.recorder import RecordingState
from app.transcription.live_stt import LiveSttWorker, preload_live_model
from app.ui.overlay_window import OverlayWindow, RecPillWindow
from app.utils.hotkeys import GlobalHotkeyManager

logger = logging.getLogger(__name__)


class VinxaController(QObject):
    """Central coordinator for Vinxa Desktop live capture, transcription, overlay & privacy."""

    request_start_recording = pyqtSignal()
    request_pause_resume = pyqtSignal()
    request_stop_recording = pyqtSignal()
    request_open_library = pyqtSignal()
    session_saved = pyqtSignal(str)
    live_partial = pyqtSignal(str, int, int, str)
    live_final = pyqtSignal(str, int, int, int, str)

    def __init__(self, app, main_window, tray, parent=None):
        super().__init__(parent)
        self.app = app
        self.main_window = main_window
        self.tray = tray

        self.data_dir = get_vinxa_data_dir()
        self.db = VinxaDatabase(self.data_dir / "vinxa.db")
        offline = self.db.get_setting("offline_mode", "1") == "1"
        self.network_guard = NetworkGuard(offline_mode=offline)

        # Crash recovery & retention cleanup on boot
        recovered = self.db.recover_crashed_sessions()
        if recovered:
            logger.info("Recovered %d unclosed session(s): %s", len(recovered), recovered)
        retention_days = int(self.db.get_setting("retention_days", "0") or "0")
        if retention_days > 0:
            deleted = auto_delete_expired(self.db, retention_days)
            if deleted:
                logger.info("Auto-deleted %d expired session(s)", deleted)

        self.overlay = OverlayWindow()
        self.overlay.set_offline(offline)
        self.rec_pill = RecPillWindow()

        self.tray.set_offline(offline)
        self.tray.offline_toggled.connect(self.set_offline_mode)
        self.tray.toggle_overlay_requested.connect(self.toggle_overlay)

        self.overlay.pause_resume_requested.connect(self.request_pause_resume)
        self.overlay.stop_requested.connect(self.request_stop_recording)
        self.overlay.consent_action.connect(self._on_consent_action)
        self.overlay.auto_detect_record_requested.connect(self.request_start_recording)
        self.rec_pill.expand_requested.connect(self._expand_from_pill)

        # Global hotkeys
        self.hotkeys = GlobalHotkeyManager(app, self)
        self.hotkey_conflicts = self.hotkeys.register_all()
        self.hotkeys.action_triggered.connect(self._on_hotkey)

        # Live session state
        self._active_session_id: str | None = None
        self._session_start_mono: float = 0.0
        self._wav_writer: StereoWavWriter | None = None
        self._mic_vad: ChannelVadChunker | None = None
        self._sys_vad: ChannelVadChunker | None = None
        self._stt_worker: LiveSttWorker | None = None
        self._sys_had_signal = False
        self._stop_confirm_until = 0.0
        self._overlay_cycle_step = 0  # 0=visible, 1=click-through, 2=hidden
        self._state = RecordingState.IDLE

        # 5-sec silence sanity check & 5-min mid-call reminder
        self._sys_check_timer = QTimer(self)
        self._sys_check_timer.setSingleShot(True)
        self._sys_check_timer.timeout.connect(self._check_sys_audio_present)

        self._mid_call_timer = QTimer(self)
        self._mid_call_timer.setSingleShot(True)
        self._mid_call_timer.timeout.connect(
            lambda: self.overlay.show_toast("Recording in progress (5 min reminder)", 3500)
        )

        # Addon A-02: Meeting Auto-Detect (poll every 5 s while idle)
        self._auto_detect_snooze_until = 0.0
        self._auto_detect_timer = QTimer(self)
        self._auto_detect_timer.setInterval(5000)
        self._auto_detect_timer.timeout.connect(self._poll_meeting_detect)
        if self.db.get_setting("addon.A-02.enabled", "1") == "1":
            self._auto_detect_timer.start()

        # Pre-warm Whisper model 2s after startup so it doesn't race startup imports
        import threading
        QTimer.singleShot(
            2000,
            lambda: threading.Thread(
                target=lambda: preload_live_model("base.en", "cpu", self.network_guard.offline_mode),
                daemon=True,
            ).start(),
        )

    def set_offline_mode(self, enabled: bool):
        self.network_guard.set_offline_mode(enabled)
        self.db.set_setting("offline_mode", "1" if enabled else "0")
        self.overlay.set_offline(enabled)
        self.tray.set_offline(enabled)

    def start_live_session(self, session_id: str, model_size: str = "base.en",
                           detected_app: str | None = None):
        self._active_session_id = session_id
        self._session_start_mono = time.monotonic()
        self._sys_had_signal = False
        self._state = RecordingState.RECORDING

        wav_path = self.data_dir / "audio" / f"{session_id}.wav"
        self._wav_writer = StereoWavWriter(wav_path, sample_rate=16000)
        self._mic_vad = ChannelVadChunker("you", rms_threshold=0.010)
        self._sys_vad = ChannelVadChunker("remote", rms_threshold=0.006)

        # Normalize model name for faster-whisper; use multilingual 'base' when non-English if available
        lang = self.db.get_setting("stt_language", "en") or "en"
        fw_model = model_size if model_size in ("tiny.en", "base.en", "small.en", "tiny", "base", "small") else "base.en"
        if lang != "en" and fw_model.endswith(".en"):
            fw_model = fw_model[:-3]
        self._stt_worker = LiveSttWorker(
            model_size=fw_model,
            device="cpu",
            offline_only=self.network_guard.offline_mode,
            language=lang,
        )
        self._stt_worker.partial_ready.connect(self._on_partial_segment)
        self._stt_worker.final_ready.connect(self._on_final_segment)
        self._stt_worker.catching_up_changed.connect(
            lambda busy: self.overlay.set_footer_status(
                "Catching up…" if busy else "Listening…"
            )
        )
        self._stt_worker.echo_leak_detected.connect(
            lambda: self.overlay.show_toast("Use headphones for best accuracy", 4000)
        )
        self._stt_worker.error_occurred.connect(
            lambda err: self.overlay.set_footer_status(f"STT note: {err[:60]}")
        )
        self._stt_worker.start()

        title = f"{detected_app or 'Meeting'} · {datetime.now().strftime('%b %d %H:%M')}"
        self.db.create_session(
            session_id=session_id,
            title=title,
            started_at_ms=int(time.time() * 1000),
            audio_path=str(wav_path),
            model=fw_model,
            offline=self.network_guard.offline_mode,
            detected_app=detected_app,
        )

        self.overlay.clear_transcript()
        self.overlay.set_recording_state(RecordingState.RECORDING, 0.0)
        self.overlay.show()
        self.overlay.raise_()
        self.overlay.show_toast("● Recording started", 1500)
        if self.db.get_setting("consent_reminder", "1") == "1":
            self.overlay.show_consent_banner()
        self.rec_pill.hide()
        self._overlay_cycle_step = 0

        self._sys_check_timer.start(5000)
        self._mid_call_timer.start(300000)

    def feed_mic_audio(self, chunk: np.ndarray):
        if self._state != RecordingState.RECORDING:
            return
        if self._wav_writer:
            self._wav_writer.write_mic(chunk)
        rms = float(np.sqrt(np.mean(chunk * chunk))) if len(chunk) else 0.0
        self.overlay.update_levels(mic_rms=rms)
        if self._mic_vad and self._stt_worker:
            t0_ms = int((time.monotonic() - self._session_start_mono) * 1000)
            for vc in self._mic_vad.feed(chunk, t0_ms=t0_ms):
                self._stt_worker.enqueue(vc)

    def feed_sys_audio(self, chunk: np.ndarray):
        if self._state != RecordingState.RECORDING:
            return
        if self._wav_writer:
            self._wav_writer.write_sys(chunk)
        rms = float(np.sqrt(np.mean(chunk * chunk))) if len(chunk) else 0.0
        if rms > 0.003:
            self._sys_had_signal = True
        if self._mic_vad:
            self._mic_vad.set_ducking(rms > 0.015)
        self.overlay.update_levels(sys_rms=rms)
        if self._sys_vad and self._stt_worker:
            t0_ms = int((time.monotonic() - self._session_start_mono) * 1000)
            for vc in self._sys_vad.feed(chunk, t0_ms=t0_ms):
                self._stt_worker.enqueue(vc)

    def on_state_changed(self, state: RecordingState, elapsed_s: float = 0.0):
        self._state = state
        self.overlay.set_recording_state(state, elapsed_s)
        if self.rec_pill.isVisible():
            self.rec_pill.update_state(state, elapsed_s)
        if state == RecordingState.IDLE:
            self.rec_pill.hide()

    def on_time_updated(self, elapsed_s: float):
        self.overlay.set_recording_state(self._state, elapsed_s)
        if self.rec_pill.isVisible():
            self.rec_pill.update_state(self._state, elapsed_s)

    def stop_live_session(self, duration_s: float):
        self._sys_check_timer.stop()
        self._mid_call_timer.stop()
        sid = self._active_session_id
        self._state = RecordingState.IDLE

        if self._mic_vad and self._stt_worker:
            c = self._mic_vad.flush()
            if c:
                self._stt_worker.enqueue(c)
        if self._sys_vad and self._stt_worker:
            c = self._sys_vad.flush()
            if c:
                self._stt_worker.enqueue(c)

        if self._stt_worker:
            self._stt_worker.stop(drain_timeout_s=8.0)
            self._stt_worker = None

        if self._wav_writer:
            self._wav_writer.close()
            self._wav_writer = None

        if sid:
            self.db.finish_session(
                sid,
                ended_at_ms=int(time.time() * 1000),
                duration_ms=int(duration_s * 1000),
            )
            self.session_saved.emit(sid)
        self._active_session_id = None
        self.overlay.set_recording_state(RecordingState.IDLE, 0.0)
        self.overlay.show_toast(f"Saved ({int(duration_s)}s)", 2500)

    def _on_partial_segment(self, ch: str, utt_id: int, t0: int, text: str):
        self.overlay.add_partial(ch, utt_id, t0, text)
        self.live_partial.emit(ch, utt_id, t0, text)

    def _on_final_segment(self, ch: str, utt_id: int, t0: int, t1: int, text: str, conf: float):
        if self._active_session_id:
            # Persist to SQLite BEFORE emitting to UI (03-AUDIO-AND-STT-PIPELINE.md §6)
            self.db.insert_segment(
                self._active_session_id, ch, t0, t1, text, confidence=conf
            )
        self.overlay.add_final(ch, utt_id, t0, t1, text)
        self.live_final.emit(ch, utt_id, t0, t1, text)

    def _on_consent_action(self, method: str):
        if self._active_session_id:
            self.db.log_consent(self._active_session_id, method)

    def _check_sys_audio_present(self):
        if self._state == RecordingState.RECORDING and not self._sys_had_signal:
            self.overlay.show_toast(
                "No remote audio detected: is call output on the default device?", 5000
            )

    def _poll_meeting_detect(self):
        if self._state != RecordingState.IDLE:
            return
        if time.monotonic() < self._auto_detect_snooze_until:
            return
        app_name = detect_active_meeting()
        if app_name:
            self._auto_detect_snooze_until = time.monotonic() + 900  # 15 min snooze
            if not self.overlay.isVisible():
                self.overlay.show()
            self.overlay.show_toast(
                f"{app_name} meeting detected: Record?",
                duration_ms=10000,
                show_record_btn=True,
            )

    def toggle_overlay(self):
        if not self.overlay.isVisible():
            self.overlay.show()
            self.rec_pill.hide()
            self._overlay_cycle_step = 0
        elif self._overlay_cycle_step == 0:
            self.overlay.toggle_click_through()
            self._overlay_cycle_step = 1
        else:
            if self._overlay_cycle_step == 1:
                self.overlay.toggle_click_through()
            self.overlay.hide()
            self._overlay_cycle_step = 2
            if self._state in (RecordingState.RECORDING, RecordingState.PAUSED):
                self.rec_pill.show()

    def _expand_from_pill(self):
        self.rec_pill.hide()
        self.overlay.show()
        self._overlay_cycle_step = 0

    def add_bookmark(self):
        if not self._active_session_id:
            return
        t_ms = int((time.monotonic() - self._session_start_mono) * 1000)
        text = "★ bookmark"
        self.db.insert_segment(self._active_session_id, "you", t_ms, t_ms + 100, text, 1.0)
        self.overlay.add_final("you", 900000 + t_ms, t_ms, t_ms + 100, text)
        self.overlay.show_toast("★ Bookmark added", 1500)

    def _on_hotkey(self, action: str):
        if action == "record_toggle":
            if self._state == RecordingState.IDLE:
                self.request_start_recording.emit()
            else:
                now = time.monotonic()
                if now <= self._stop_confirm_until:
                    self._stop_confirm_until = 0.0
                    self.request_stop_recording.emit()
                else:
                    self._stop_confirm_until = now + 3.0
                    if not self.overlay.isVisible():
                        self.overlay.show()
                    self.overlay.show_toast("Press Ctrl+Alt+R again to stop", 3000)
        elif action == "pause_resume":
            self.request_pause_resume.emit()
        elif action == "stop_save":
            self.request_stop_recording.emit()
        elif action == "toggle_overlay":
            self.toggle_overlay()
        elif action == "open_library":
            self.request_open_library.emit()
        elif action == "bookmark":
            self.add_bookmark()

    def shutdown(self):
        self.hotkeys.unregister_all()
        self._auto_detect_timer.stop()
        if self._active_session_id:
            self.stop_live_session(time.monotonic() - self._session_start_mono)
        self.overlay.close()
        self.rec_pill.close()
        self.db.close()
