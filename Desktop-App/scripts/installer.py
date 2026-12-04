"""VaartaNotes Windows Installer & First-Run Bootstrapper.

Extracts the VaartaNotes Desktop-App payload to %LOCALAPPDATA%\\VaartaNotes,
sets up an isolated .venv (via uv or python), creates Start Menu & Desktop
shortcuts, and launches VaartaNotes.
"""
from __future__ import annotations

import io
import os
import shutil
import subprocess
import sys
import threading
import tkinter as tk
from tkinter import ttk
import urllib.request
import zipfile
from pathlib import Path

APP_NAME = "VaartaNotes"
TAGLINE = "Every call, every app, one transcript."
UV_ZIP_URL = "https://github.com/astral-sh/uv/releases/latest/download/uv-x86_64-pc-windows-msvc.zip"

CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)


def _bundle_root() -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS)
    return Path(__file__).resolve().parent.parent


def _install_dir() -> Path:
    local_app = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
    return Path(local_app) / APP_NAME


def _find_uv(tools_dir: Path) -> Path | None:
    candidates = [
        shutil.which("uv"),
        str(tools_dir / "uv.exe"),
        str(Path.home() / ".local" / "bin" / "uv.exe"),
        str(Path.home() / ".cargo" / "bin" / "uv.exe"),
    ]
    for c in candidates:
        if c and Path(c).is_file():
            return Path(c)
    return None


def _download_uv(tools_dir: Path, log_cb) -> Path:
    tools_dir.mkdir(parents=True, exist_ok=True)
    uv_exe = tools_dir / "uv.exe"
    log_cb("Downloading standalone uv package manager...")
    req = urllib.request.Request(UV_ZIP_URL, headers={"User-Agent": "VaartaNotes-Installer/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = resp.read()
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        for name in zf.namelist():
            if name.lower().endswith("uv.exe"):
                uv_exe.write_bytes(zf.read(name))
                break
    if not uv_exe.is_file():
        raise RuntimeError("Failed to extract uv.exe from archive.")
    return uv_exe


def _run_cmd(cmd: list[str], cwd: Path, log_cb) -> int:
    proc = subprocess.Popen(
        cmd,
        cwd=str(cwd),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
        creationflags=CREATE_NO_WINDOW,
    )
    assert proc.stdout is not None
    for line in proc.stdout:
        s = line.strip()
        if s:
            log_cb(s)
    return proc.wait()


def _create_shortcuts(install_dir: Path, log_cb) -> None:
    pythonw = install_dir / ".venv" / "Scripts" / "pythonw.exe"
    if not pythonw.is_file():
        pythonw = install_dir / ".venv" / "Scripts" / "python.exe"
    main_py = install_dir / "main.py"
    icon_path = install_dir / "resources" / "vaartanotes.ico"
    start_menu = Path(os.environ.get("APPDATA", "")) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / f"{APP_NAME}.lnk"
    desktop = Path.home() / "Desktop" / f"{APP_NAME}.lnk"

    targets = [p for p in (start_menu, desktop) if p.parent.exists()]
    if not targets:
        return

    ps_lines = ["$ws = New-Object -ComObject WScript.Shell"]
    for lnk in targets:
        ps_lines.extend([
            f'$sc = $ws.CreateShortcut("{lnk}")',
            f'$sc.TargetPath = "{pythonw}"',
            f'$sc.Arguments = \'"{main_py}"\'',
            f'$sc.WorkingDirectory = "{install_dir}"',
            f'$sc.Description = "{APP_NAME} — {TAGLINE}"',
        ])
        if icon_path.is_file():
            ps_lines.append(f'$sc.IconLocation = "{icon_path},0"')
        ps_lines.append("$sc.Save()")

    subprocess.run(
        ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", "; ".join(ps_lines)],
        creationflags=CREATE_NO_WINDOW,
        check=False,
    )
    log_cb("Created Desktop and Start Menu shortcuts.")


class InstallerApp:
    def __init__(self) -> None:
        self.root = tk.Tk()
        self.root.title(f"{APP_NAME} Setup")
        self.root.geometry("520x340")
        self.root.resizable(False, False)
        self.root.configure(bg="#FAF8F4")

        ico = _bundle_root() / "resources" / "vaartanotes.ico"
        if ico.is_file():
            try:
                self.root.iconbitmap(str(ico))
            except Exception:
                pass

        # Header bar
        header = tk.Frame(self.root, bg="#111110", height=64)
        header.pack(fill="x")
        header.pack_propagate(False)
        tk.Label(
            header,
            text=APP_NAME,
            bg="#111110",
            fg="#F7F5F0",
            font=("Georgia", 18, "bold"),
        ).pack(side="left", padx=20, pady=14)
        tk.Label(
            header,
            text="100% LOCAL · WINDOWS",
            bg="#111110",
            fg="#86C5A3",
            font=("Consolas", 9, "bold"),
        ).pack(side="right", padx=20)

        body = tk.Frame(self.root, bg="#FAF8F4", padx=22, pady=18)
        body.pack(fill="both", expand=True)

        self.status_var = tk.StringVar(value="Preparing VaartaNotes installation...")
        tk.Label(
            body,
            textvariable=self.status_var,
            bg="#FAF8F4",
            fg="#181816",
            font=("Segoe UI", 10, "bold"),
            anchor="w",
        ).pack(fill="x", pady=(0, 8))

        style = ttk.Style()
        style.theme_use("clam")
        style.configure(
            "Vaarta.Horizontal.TProgressbar",
            troughcolor="#EFECE4",
            background="#D9532F",
            bordercolor="#E6E1D6",
            lightcolor="#D9532F",
            darkcolor="#D9532F",
        )
        self.progress = ttk.Progressbar(
            body,
            style="Vaarta.Horizontal.TProgressbar",
            mode="indeterminate",
            length=470,
        )
        self.progress.pack(fill="x", pady=(0, 12))
        self.progress.start(14)

        self.log_box = tk.Text(
            body,
            height=9,
            bg="#FFFFFF",
            fg="#5E5B54",
            font=("Consolas", 8),
            relief="solid",
            bd=1,
            highlightthickness=0,
            state="disabled",
        )
        self.log_box.pack(fill="both", expand=True)

        btn_row = tk.Frame(body, bg="#FAF8F4")
        btn_row.pack(fill="x", pady=(10, 0))
        self.action_btn = tk.Button(
            btn_row,
            text="Installing...",
            state="disabled",
            bg="#F2E7B8",
            fg="#181816",
            font=("Segoe UI", 9, "bold"),
            relief="solid",
            bd=1,
            padx=14,
            pady=4,
            command=self._start_install,
        )
        self.action_btn.pack(side="right")

        self.root.after(150, self._start_install)

    def _log(self, text: str) -> None:
        def _append() -> None:
            self.log_box.configure(state="normal")
            self.log_box.insert("end", text + "\n")
            self.log_box.see("end")
            self.log_box.configure(state="disabled")
        self.root.after(0, _append)

    def _set_status(self, text: str) -> None:
        self.root.after(0, lambda: self.status_var.set(text))

    def _start_install(self) -> None:
        self.action_btn.configure(state="disabled", text="Installing...")
        self.progress.start(14)
        threading.Thread(target=self._run_install, daemon=True).start()

    def _run_install(self) -> None:
        try:
            install_dir = _install_dir()
            install_dir.mkdir(parents=True, exist_ok=True)

            self._set_status(f"Installing application files to {install_dir}...")
            payload_zip = _bundle_root() / "payload.zip"
            if not payload_zip.is_file():
                raise FileNotFoundError(f"Missing payload.zip at {payload_zip}")

            with zipfile.ZipFile(payload_zip, "r") as zf:
                zf.extractall(install_dir)
            self._log(f"Extracted VaartaNotes files to {install_dir}")

            venv_py = install_dir / ".venv" / "Scripts" / "python.exe"
            venv_pyw = install_dir / ".venv" / "Scripts" / "pythonw.exe"
            needs_env = True
            if venv_py.is_file():
                chk = subprocess.run(
                    [str(venv_py), "-c", "import PyQt6, sounddevice, numpy, faster_whisper"],
                    creationflags=CREATE_NO_WINDOW,
                    capture_output=True,
                )
                if chk.returncode == 0:
                    needs_env = False
                    self._log("Existing Python environment verified.")

            if needs_env:
                self._set_status("Setting up local Python & AI transcription environment (first run)...")
                tools_dir = install_dir / "tools"
                uv_exe = _find_uv(tools_dir)
                if uv_exe is None:
                    try:
                        uv_exe = _download_uv(tools_dir, self._log)
                    except Exception as exc:
                        self._log(f"Could not download uv ({exc}); trying system Python...")

                installed = False
                if uv_exe is not None:
                    self._log(f"Using uv: {uv_exe}")
                    rc = _run_cmd([str(uv_exe), "sync", "--extra", "cpu"], install_dir, self._log)
                    if rc == 0:
                        _run_cmd([str(uv_exe), "pip", "install", "qrcode[pil]"], install_dir, self._log)
                        installed = True

                if not installed:
                    sys_py = shutil.which("python") or shutil.which("py")
                    if not sys_py:
                        raise RuntimeError(
                            "Python 3.10+ or internet access for uv is required for first-time setup."
                        )
                    self._log(f"Using system Python: {sys_py}")
                    if _run_cmd([sys_py, "-m", "venv", ".venv"], install_dir, self._log) != 0:
                        raise RuntimeError("Failed to create .venv")
                    if _run_cmd([str(venv_py), "-m", "pip", "install", "-r", "requirements.txt", "qrcode[pil]"], install_dir, self._log) != 0:
                        raise RuntimeError("pip install failed. Check network connection.")

            self._set_status("Creating shortcuts...")
            _create_shortcuts(install_dir, self._log)

            self._set_status("Launching VaartaNotes...")
            launcher = venv_pyw if venv_pyw.is_file() else venv_py
            subprocess.Popen(
                [str(launcher), str(install_dir / "main.py")],
                cwd=str(install_dir),
                creationflags=CREATE_NO_WINDOW,
            )
            self.root.after(900, self.root.destroy)
        except Exception as exc:
            self._log(f"ERROR: {exc}")
            self._set_status("Setup failed — see log below")
            self.root.after(0, lambda: (
                self.progress.stop(),
                self.action_btn.configure(state="normal", text="Retry Setup"),
            ))

    def run(self) -> None:
        self.root.mainloop()


if __name__ == "__main__":
    InstallerApp().run()
