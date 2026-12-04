import sys
import os
import logging
import logging.handlers
import platform
import traceback
import warnings
import ctypes
from pathlib import Path

# Set Windows AppUserModelID so the taskbar shows our icon, not Python's.
# Must be called before QApplication is created. Uses explicit arg/res types
# to ensure the wide string is passed correctly.
try:
    _SetAppID = ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID
    _SetAppID.argtypes = [ctypes.c_wchar_p]
    _SetAppID.restype = ctypes.HRESULT
    _SetAppID("VaartaNotes.Desktop.1")
except Exception:
    pass

# --- Logging setup (before anything else) ---
try:
    LOG_DIR = Path.home() / ".vinxa"
    LOG_DIR.mkdir(parents=True, exist_ok=True)
except OSError:
    LOG_DIR = Path(__file__).resolve().parent / "vinxa_data"
    LOG_DIR.mkdir(parents=True, exist_ok=True)
LOG_FILE = LOG_DIR / "vinxa.log"

_log_handlers = [
    logging.handlers.RotatingFileHandler(
        LOG_FILE, maxBytes=2 * 1024 * 1024, backupCount=3, encoding="utf-8"
    ),
]
# Under a real console (start_debug.bat runs `python`, not `pythonw`) also
# log to it — the stderr redirect below would otherwise leave it blank.
if sys.stderr is not None:
    _log_handlers.append(logging.StreamHandler(sys.stderr))
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=_log_handlers,
)
logger = logging.getLogger("vinxa")
logger.info("VaartaNotes starting — Python %s on %s", sys.version, platform.platform())

# Redirect stderr to log file so uncaught tracebacks are captured
class _StderrToLog:
    def __init__(self, logger):
        self._logger = logger
        self._buf = ""

    def write(self, msg):
        if msg and msg.strip():
            self._logger.error(msg.rstrip())

    def flush(self):
        pass

sys.stderr = _StderrToLog(logger)

# Suppress noisy torchcodec warnings (we use soundfile for audio loading).
warnings.filterwarnings("ignore", module=r"pyannote\.audio\.core\.io")
warnings.filterwarnings("ignore", message=".*std\\(\\).*degrees of freedom.*")

# PyAV >= 17 removed `metadata_errors` kwarg from av.open(); shim it for faster-whisper.
try:
    import av as _av
    _orig_av_open = _av.open
    def _compat_av_open(*args, **kwargs):
        kwargs.pop("metadata_errors", None)
        return _orig_av_open(*args, **kwargs)
    _av.open = _compat_av_open
except Exception:
    pass

# Fix DLL search path for PyTorch before QApplication init.
try:
    import torch as _torch
    _torch_lib = os.path.join(os.path.dirname(_torch.__file__), "lib")
    if os.path.isdir(_torch_lib):
        os.add_dll_directory(_torch_lib)
    del _torch, _torch_lib
except ImportError:
    pass

from PyQt6.QtWidgets import QApplication, QMessageBox
from PyQt6.QtGui import QIcon


def get_log_file():
    """Return the path to the log file."""
    return LOG_FILE


def get_log_tail(lines=30):
    """Return the last N lines of the log file."""
    try:
        text = LOG_FILE.read_text(encoding="utf-8", errors="replace")
        return "\n".join(text.splitlines()[-lines:])
    except OSError:
        return "(could not read log file)"


def build_bug_report_url(error_text=""):
    """Build a GitHub issue URL pre-filled with system info and error details."""
    import urllib.parse

    body_parts = [
        "## Description",
        "(Describe what you were doing when the problem occurred)",
        "",
        "## System Info",
        f"- **OS:** {platform.platform()}",
        f"- **Python:** {sys.version.split()[0]}",
    ]

    try:
        import torch
        body_parts.append(f"- **PyTorch:** {torch.__version__}")
        body_parts.append(f"- **CUDA available:** {torch.cuda.is_available()}")
    except ImportError:
        body_parts.append("- **PyTorch:** not installed")

    if error_text:
        body_parts.extend([
            "",
            "## Error",
            "```",
            error_text[-1500:],  # Trim to avoid URL length limits
            "```",
        ])

    body_parts.extend([
        "",
        "## Recent Log",
        "```",
        get_log_tail(15),
        "```",
    ])

    body = "\n".join(body_parts)
    params = urllib.parse.urlencode({
        "title": "[Bug] ",
        "body": body,
        "labels": "bug",
    })
    return f"https://github.com/ObscureAintSecure/TalkTrack/issues/new?{params}"


def _exception_handler(exc_type, exc_value, exc_tb):
    """Global exception handler — log the error and show a crash dialog."""
    if exc_type == KeyboardInterrupt:
        sys.exit(0)

    error_text = "".join(traceback.format_exception(exc_type, exc_value, exc_tb))
    logger.critical("Uncaught exception:\n%s", error_text)

    try:
        import webbrowser
        msg = QMessageBox()
        msg.setWindowTitle("VaartaNotes — Unexpected Error")
        msg.setIcon(QMessageBox.Icon.Critical)
        msg.setText("VaartaNotes encountered an unexpected error.")
        msg.setInformativeText(str(exc_value))
        msg.setDetailedText(error_text)

        report_btn = msg.addButton("Report Bug", QMessageBox.ButtonRole.ActionRole)
        open_log_btn = msg.addButton("Open Log", QMessageBox.ButtonRole.HelpRole)
        msg.addButton(QMessageBox.StandardButton.Close)

        msg.exec()

        clicked = msg.clickedButton()
        if clicked == report_btn:
            webbrowser.open(build_bug_report_url(error_text))
        elif clicked == open_log_btn:
            os.startfile(str(LOG_FILE))
    except Exception:
        pass


def load_stylesheet():
    style_path = Path(__file__).parent / "resources" / "style.qss"
    if style_path.exists():
        return style_path.read_text()
    return ""


def main():
    # Single-instance lock (04-UI-UX-AND-TRAY-SPEC.md §2)
    try:
        _mutex = ctypes.windll.kernel32.CreateMutexW(None, False, "VaartaNotesSingleInstanceMutex")
        if ctypes.windll.kernel32.GetLastError() == 183:  # ERROR_ALREADY_EXISTS
            logger.info("Another VaartaNotes instance is already running; exiting.")
            return
    except Exception:
        _mutex = None

    app = QApplication(sys.argv)
    app.setApplicationName("VaartaNotes")
    app.setOrganizationName("Vinxa")

    # Set app icon
    from PyQt6.QtGui import QIcon
    icon_path = Path(__file__).parent / "resources" / "vaartanotes.ico"
    if not icon_path.exists():
        icon_path = Path(__file__).parent / "resources" / "favicon.ico"
    if icon_path.exists():
        app.setWindowIcon(QIcon(str(icon_path)))

    # Install global exception handler
    sys.excepthook = _exception_handler

    # Apply dark theme stylesheet
    stylesheet = load_stylesheet()
    if stylesheet:
        app.setStyleSheet(stylesheet)

    # Show editorial VaartaNotes splash screen while heavy modules load
    from PyQt6.QtWidgets import QSplashScreen
    from PyQt6.QtGui import QPixmap, QPainter, QColor, QFont, QPen
    from PyQt6.QtCore import Qt, QRect

    splash_w, splash_h = 420, 210
    splash_pixmap = QPixmap(splash_w, splash_h)
    splash_pixmap.fill(Qt.GlobalColor.transparent)
    painter = QPainter(splash_pixmap)
    painter.setRenderHint(QPainter.RenderHint.Antialiasing)

    # Rounded jet-black card with subtle border
    painter.setPen(QPen(QColor("#262623"), 1.5))
    painter.setBrush(QColor("#111110"))
    painter.drawRoundedRect(2, 2, splash_w - 4, splash_h - 4, 20, 20)

    # Top forest-green accent pill
    painter.setPen(Qt.PenStyle.NoPen)
    painter.setBrush(QColor("#0F261C"))
    painter.drawRoundedRect(14, 14, splash_w - 28, 4, 2, 2)

    # Logo emblem
    logo_png = Path(__file__).parent / "resources" / "vaartanotes_logo.png"
    if logo_png.exists():
        lm = QPixmap(str(logo_png)).scaled(
            54, 54, Qt.AspectRatioMode.KeepAspectRatio, Qt.TransformationMode.SmoothTransformation
        )
        painter.drawPixmap((splash_w - lm.width()) // 2, 28, lm)

    # Serif Brand Title
    painter.setPen(QColor("#FAF8F4"))
    painter.setFont(QFont("Instrument Serif", 22, QFont.Weight.DemiBold))
    painter.drawText(QRect(0, 88, splash_w, 36), Qt.AlignmentFlag.AlignCenter, "VaartaNotes")

    # Tagline
    painter.setPen(QColor("#9DB2A6"))
    painter.setFont(QFont("Inter", 9))
    painter.drawText(
        QRect(0, 124, splash_w, 22),
        Qt.AlignmentFlag.AlignCenter,
        "Every call, every app, one transcript.",
    )

    # Progress track + terracotta/mint bar
    painter.setPen(Qt.PenStyle.NoPen)
    painter.setBrush(QColor("#214536"))
    painter.drawRoundedRect(70, 158, splash_w - 140, 5, 2.5, 2.5)
    painter.setBrush(QColor("#D9532F"))
    painter.drawRoundedRect(70, 158, (splash_w - 140) // 2, 5, 2.5, 2.5)

    # Monospace status
    painter.setPen(QColor("#86C5A3"))
    painter.setFont(QFont("JetBrains Mono", 8))
    painter.drawText(
        QRect(0, 172, splash_w, 20),
        Qt.AlignmentFlag.AlignCenter,
        "Initializing local engine · Offline ready",
    )
    painter.end()

    splash = QSplashScreen(splash_pixmap, Qt.WindowType.FramelessWindowHint | Qt.WindowType.WindowStaysOnTopHint)
    splash.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground, True)
    splash.show()
    app.processEvents()

    from app.main_window import MainWindow
    window = MainWindow()
    if icon_path.exists():
        window.setWindowIcon(QIcon(str(icon_path)))
    window.show()
    splash.finish(window)

    # Force taskbar icon via Win32 API (needed for Microsoft Store Python)
    if icon_path.exists():
        try:
            WM_SETICON = 0x0080
            IMAGE_ICON = 1
            LR_LOADFROMFILE = 0x0010
            hwnd = int(window.winId())
            hicon_big = ctypes.windll.user32.LoadImageW(
                None, str(icon_path), IMAGE_ICON, 48, 48,
                LR_LOADFROMFILE,
            )
            hicon_small = ctypes.windll.user32.LoadImageW(
                None, str(icon_path), IMAGE_ICON, 16, 16,
                LR_LOADFROMFILE,
            )
            if hicon_big:
                ctypes.windll.user32.SendMessageW(hwnd, WM_SETICON, 1, hicon_big)
            if hicon_small:
                ctypes.windll.user32.SendMessageW(hwnd, WM_SETICON, 0, hicon_small)
        except Exception:
            pass

    # Set AppUserModelID on the window itself (not just the process).
    # MS Store Python's AppX manifest can override the process-level ID,
    # but per-window IDs via SHGetPropertyStoreForWindow take precedence.
    try:
        from comtypes import GUID
        hwnd = int(window.winId())
        IID_IPropertyStore = GUID("{886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99}")

        SHGetPropertyStoreForWindow = ctypes.windll.shell32.SHGetPropertyStoreForWindow
        SHGetPropertyStoreForWindow.argtypes = [
            ctypes.c_void_p, ctypes.POINTER(GUID), ctypes.POINTER(ctypes.c_void_p)
        ]
        SHGetPropertyStoreForWindow.restype = ctypes.HRESULT

        ppv = ctypes.c_void_p()
        hr = SHGetPropertyStoreForWindow(hwnd, ctypes.byref(IID_IPropertyStore), ctypes.byref(ppv))
        if hr == 0 and ppv.value:
            from app.utils.start_menu import _property_store_set_string
            _property_store_set_string(ppv.value, "VaartaNotes.Desktop.1")
            logger.info("Set per-window AppUserModelID")
    except Exception as e:
        logger.debug("Could not set per-window AppUserModelID: %s", e)

    logger.info("VaartaNotes UI ready")
    sys.exit(app.exec())


if __name__ == "__main__":
    main()
