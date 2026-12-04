"""Windows global hotkeys via RegisterHotKey + Qt nativeEventFilter."""
import ctypes
import ctypes.wintypes
import logging
from PyQt6.QtCore import QAbstractNativeEventFilter, QObject, pyqtSignal

logger = logging.getLogger(__name__)

WM_HOTKEY = 0x0312
MOD_ALT = 0x0001
MOD_CONTROL = 0x0002
MOD_SHIFT = 0x0004
MOD_WIN = 0x0008
MOD_NOREPEAT = 0x4000

DEFAULT_HOTKEYS = {
    "record_toggle": "Ctrl+Alt+R",
    "pause_resume": "Ctrl+Alt+P",
    "stop_save": "Ctrl+Alt+S",
    "toggle_overlay": "Ctrl+Alt+O",
    "open_library": "Ctrl+Alt+L",
    "bookmark": "Ctrl+Alt+B",
}


def parse_hotkey(combo: str) -> tuple[int, int] | None:
    """Parse 'Ctrl+Alt+R' into (modifiers, virtual_key_code)."""
    parts = [p.strip().upper() for p in combo.split("+") if p.strip()]
    if not parts:
        return None
    mods = MOD_NOREPEAT
    key_part = parts[-1]
    for m in parts[:-1]:
        if m in ("CTRL", "CONTROL"):
            mods |= MOD_CONTROL
        elif m == "ALT":
            mods |= MOD_ALT
        elif m == "SHIFT":
            mods |= MOD_SHIFT
        elif m in ("WIN", "META", "SUPER"):
            mods |= MOD_WIN
    if len(key_part) == 1 and ("A" <= key_part <= "Z" or "0" <= key_part <= "9"):
        vk = ord(key_part)
        return mods, vk
    if key_part.startswith("F") and key_part[1:].isdigit():
        f_num = int(key_part[1:])
        if 1 <= f_num <= 24:
            return mods, 0x6F + f_num
    return None


class _WinHotkeyFilter(QAbstractNativeEventFilter):
    def __init__(self, callback):
        super().__init__()
        self._callback = callback

    def nativeEventFilter(self, eventType, message):
        if eventType in (b"windows_generic_MSG", b"windows_dispatcher_MSG"):
            msg = ctypes.wintypes.MSG.from_address(int(message))
            if msg.message == WM_HOTKEY:
                self._callback(int(msg.wParam))
                return True, 0
        return False, 0


class GlobalHotkeyManager(QObject):
    """Registers system-wide Windows hotkeys that work while any app is focused."""

    action_triggered = pyqtSignal(str)  # action name from DEFAULT_HOTKEYS

    def __init__(self, app, parent=None):
        super().__init__(parent)
        self._app = app
        self._registered: dict[int, str] = {}
        self._next_id = 100
        self._filter = _WinHotkeyFilter(self._on_hotkey_id)
        self._app.installNativeEventFilter(self._filter)

    def register_all(self, bindings: dict[str, str] | None = None) -> list[str]:
        """Register hotkeys; returns list of action names that conflicted/failed."""
        self.unregister_all()
        combos = dict(DEFAULT_HOTKEYS)
        if bindings:
            combos.update(bindings)

        conflicts = []
        user32 = ctypes.windll.user32
        for action, combo in combos.items():
            parsed = parse_hotkey(combo)
            if parsed is None:
                conflicts.append(f"{action} ({combo})")
                continue
            mods, vk = parsed
            hk_id = self._next_id
            self._next_id += 1
            ok = user32.RegisterHotKey(None, hk_id, mods, vk)
            if ok:
                self._registered[hk_id] = action
            else:
                logger.warning("Global hotkey conflict for %s (%s)", action, combo)
                conflicts.append(f"{action} ({combo})")
        return conflicts

    def unregister_all(self):
        try:
            user32 = ctypes.windll.user32
            for hk_id in list(self._registered.keys()):
                user32.UnregisterHotKey(None, hk_id)
        except Exception:
            pass
        self._registered.clear()

    def _on_hotkey_id(self, hk_id: int):
        action = self._registered.get(hk_id)
        if action:
            self.action_triggered.emit(action)
