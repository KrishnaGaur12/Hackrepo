"""Build VaartaNotes Windows Installer (.exe) and publish to website downloads."""
from __future__ import annotations

import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = ROOT.parent
PAYLOAD_ZIP = ROOT / "payload.zip"

INCLUDE_FILES = [
    "main.py",
    "pyproject.toml",
    "uv.lock",
    "requirements.txt",
    "README.md",
    "LICENSE",
    "start.bat",
    "start_debug.bat",
]
INCLUDE_DIRS = ["app", "resources"]


def build_payload() -> None:
    if PAYLOAD_ZIP.exists():
        PAYLOAD_ZIP.unlink()
    with zipfile.ZipFile(PAYLOAD_ZIP, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for rel in INCLUDE_FILES:
            p = ROOT / rel
            if p.is_file():
                zf.write(p, rel)
        for d in INCLUDE_DIRS:
            base = ROOT / d
            for path in base.rglob("*"):
                if path.is_dir():
                    continue
                if "__pycache__" in path.parts or path.suffix == ".pyc":
                    continue
                zf.write(path, path.relative_to(ROOT))
    print(f"Created {PAYLOAD_ZIP} ({PAYLOAD_ZIP.stat().st_size / 1024:.1f} KB)")


def build_exe() -> None:
    icon = ROOT / "resources" / "vaartanotes.ico"
    cmd = [
        sys.executable,
        "-m",
        "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onefile",
        "--windowed",
        "--name",
        "vaartanotes-desktop",
        "--add-data",
        f"{PAYLOAD_ZIP};.",
        "--add-data",
        f"{icon};resources",
        "--icon",
        str(icon),
        str(ROOT / "scripts" / "installer.py"),
    ]
    subprocess.run(cmd, cwd=str(ROOT), check=True)

    built = ROOT / "dist" / "vaartanotes-desktop.exe"
    for dest_dir in (REPO_ROOT / "public" / "downloads", REPO_ROOT / "dist-web" / "downloads"):
        dest_dir.mkdir(parents=True, exist_ok=True)
        dest = dest_dir / "vaartanotes-desktop.exe"
        shutil.copy2(built, dest)
        print(f"Published {dest} ({dest.stat().st_size / (1024 * 1024):.2f} MB)")


if __name__ == "__main__":
    build_payload()
    build_exe()
