"""4-screen skippable Onboarding Wizard (04-UI-UX-AND-TRAY-SPEC.md §6)."""
import time
import numpy as np
from PyQt6.QtCore import Qt, QTimer
from PyQt6.QtWidgets import (
    QCheckBox,
    QDialog,
    QHBoxLayout,
    QLabel,
    QProgressBar,
    QPushButton,
    QStackedWidget,
    QVBoxLayout,
    QWidget,
)


class OnboardingDialog(QDialog):
    """First-run onboarding: Welcome -> Audio Check -> Model Benchmark -> Privacy & Hotkeys."""

    def __init__(self, db, parent=None):
        super().__init__(parent)
        self.db = db
        self.setWindowTitle("Welcome to VaartaNotes")
        self.setMinimumSize(540, 380)
        self.offline_enabled = True
        self.selected_model = "base.en"

        self._stack = QStackedWidget()
        self._mic_stream = None
        self._setup_pages()

        root = QVBoxLayout(self)
        root.addWidget(self._stack, stretch=1)

        nav = QHBoxLayout()
        self._skip_btn = QPushButton("Skip setup")
        self._skip_btn.clicked.connect(self.accept)
        nav.addWidget(self._skip_btn)
        nav.addStretch()
        self._back_btn = QPushButton("Back")
        self._back_btn.clicked.connect(self._go_back)
        self._back_btn.setEnabled(False)
        nav.addWidget(self._back_btn)
        self._next_btn = QPushButton("Get started")
        self._next_btn.setStyleSheet("background: #F2E7B8; color: #181816; font-weight: 600; padding: 6px 16px; border: 1px solid #262623; border-radius: 12px;")
        self._next_btn.clicked.connect(self._go_next)
        nav.addWidget(self._next_btn)
        root.addLayout(nav)

    def _setup_pages(self):
        # Page 1: Welcome
        p1 = QWidget()
        l1 = QVBoxLayout(p1)
        l1.addStretch()
        title = QLabel("VaartaNotes")
        title.setStyleSheet("font-family: 'EB Garamond', 'Georgia', serif; font-size: 26px; font-weight: bold; color: #1E1F1D;")
        title.setAlignment(Qt.AlignmentFlag.AlignCenter)
        sub = QLabel("Every call, every app, one transcript.\n100% local on your laptop — no bots, no cloud.")
        sub.setAlignment(Qt.AlignmentFlag.AlignCenter)
        sub.setStyleSheet("font-size: 13px; color: #6E6F6A;")
        l1.addWidget(title)
        l1.addWidget(sub)
        l1.addStretch()
        self._stack.addWidget(p1)

        # Page 2: Audio Check
        p2 = QWidget()
        l2 = QVBoxLayout(p2)
        l2.addWidget(QLabel("<b>Step 2: Audio Check</b> — Say hello or play a sound to verify both channels."))
        l2.addWidget(QLabel("Tip: Use headphones/headset for best speaker separation."))
        l2.addWidget(QLabel("Microphone (You):"))
        self._mic_bar = QProgressBar()
        self._mic_bar.setRange(0, 100)
        l2.addWidget(self._mic_bar)
        l2.addWidget(QLabel("System Audio (Remote):"))
        self._sys_bar = QProgressBar()
        self._sys_bar.setRange(0, 100)
        l2.addWidget(self._sys_bar)
        self._audio_status = QLabel("Click 'Test Mic' to check input levels.")
        l2.addWidget(self._audio_status)
        test_btn = QPushButton("Test Mic")
        test_btn.clicked.connect(self._start_mic_test)
        l2.addWidget(test_btn)
        l2.addStretch()
        self._stack.addWidget(p2)

        # Page 3: Model Check
        p3 = QWidget()
        l3 = QVBoxLayout(p3)
        l3.addWidget(QLabel("<b>Step 3: Local Whisper Model Check</b>"))
        self._model_lbl = QLabel("Verifying local Whisper model (base.en)…")
        l3.addWidget(self._model_lbl)
        self._bench_bar = QProgressBar()
        self._bench_bar.setRange(0, 100)
        l3.addWidget(self._bench_bar)
        bench_btn = QPushButton("Run Quick Model Check")
        bench_btn.clicked.connect(self._run_model_check)
        l3.addWidget(bench_btn)
        l3.addStretch()
        self._stack.addWidget(p3)

        # Page 4: Privacy & Hotkeys
        p4 = QWidget()
        l4 = QVBoxLayout(p4)
        l4.addWidget(QLabel("<b>Step 4: Privacy & Global Hotkeys</b>"))
        l4.addWidget(QLabel(
            "• Recording-consent laws vary by jurisdiction. Vinxa shows a non-blocking\n"
            "  consent reminder and logs your acknowledgement locally.\n"
            "• Ctrl+Alt+R : Start / Stop recording (from any app)\n"
            "• Ctrl+Alt+P : Pause / Resume (releases mic)\n"
            "• Ctrl+Alt+S : Stop & Save immediately\n"
            "• Ctrl+Alt+O : Toggle live overlay\n"
            "• Ctrl+Alt+L : Open Library"
        ))
        self._offline_chk = QCheckBox("Offline Mode ON (blocks all outbound network requests)")
        self._offline_chk.setChecked(True)
        l4.addWidget(self._offline_chk)
        l4.addStretch()
        self._stack.addWidget(p4)

    def _start_mic_test(self):
        self._stop_mic_test()
        try:
            import sounddevice as sd
            def cb(indata, frames, time_info, status):
                rms = float(np.sqrt(np.mean(indata * indata)))
                QTimer.singleShot(0, lambda: self._mic_bar.setValue(min(100, int(rms * 400))))
            self._mic_stream = sd.InputStream(samplerate=16000, channels=1, callback=cb)
            self._mic_stream.start()
            self._audio_status.setText("Mic stream active — speak to see the meter move.")
        except Exception as e:
            self._audio_status.setText(f"Mic check failed: {e}")

    def _stop_mic_test(self):
        if self._mic_stream is not None:
            try:
                self._mic_stream.stop()
                self._mic_stream.close()
            except Exception:
                pass
            self._mic_stream = None

    def _run_model_check(self):
        self._bench_bar.setValue(20)
        try:
            from faster_whisper import WhisperModel
            t0 = time.perf_counter()
            model = WhisperModel("base.en", device="cpu", compute_type="int8")
            self._bench_bar.setValue(60)
            # 2 seconds of silence benchmark
            clip = np.zeros(16000 * 2, dtype=np.float32)
            list(model.transcribe(clip, language="en")[0])
            rtf = (time.perf_counter() - t0) / 2.0
            self._bench_bar.setValue(100)
            self.selected_model = "base.en" if rtf <= 1.5 else "tiny.en"
            self._model_lbl.setText(
                f"Model ready: {self.selected_model} (load+2s clip RTF: {rtf:.2f})."
            )
        except Exception as e:
            self._bench_bar.setValue(0)
            self._model_lbl.setText(f"Model check note: {e}")

    def _go_back(self):
        idx = self._stack.currentIndex()
        if idx > 0:
            self._stack.setCurrentIndex(idx - 1)
            self._update_nav()

    def _go_next(self):
        idx = self._stack.currentIndex()
        if idx < self._stack.count() - 1:
            self._stack.setCurrentIndex(idx + 1)
            self._update_nav()
        else:
            self._stop_mic_test()
            self.offline_enabled = self._offline_chk.isChecked()
            self.db.set_setting("onboarding_done", "1")
            self.accept()

    def _update_nav(self):
        idx = self._stack.currentIndex()
        self._back_btn.setEnabled(idx > 0)
        if idx == self._stack.count() - 1:
            self._next_btn.setText("Done: press Ctrl+Alt+R to try")
        else:
            self._next_btn.setText("Next")

    def closeEvent(self, event):
        self._stop_mic_test()
        super().closeEvent(event)
