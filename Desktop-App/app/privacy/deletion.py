"""Permanent deletion mechanics matching 05-PRIVACY-AND-CONSENT.md §5."""
import logging
import os
import shutil
from pathlib import Path

from app.db.database import VinxaDatabase

logger = logging.getLogger(__name__)


def secure_delete_file(file_path: Path | str) -> bool:
    """Overwrite file contents with zeros (single pass), fsync, then unlink."""
    p = Path(file_path)
    if not p.exists() or not p.is_file():
        return False
    try:
        size = p.stat().st_size
        if size > 0:
            chunk_size = 1024 * 1024  # 1 MiB
            zeros = b"\x00" * min(size, chunk_size)
            with open(p, "r+b") as f:
                remaining = size
                while remaining > 0:
                    to_write = min(remaining, len(zeros))
                    f.write(zeros[:to_write] if to_write < len(zeros) else zeros)
                    remaining -= to_write
                f.flush()
                os.fsync(f.fileno())
        p.unlink()
        return True
    except OSError:
        logger.exception("Failed to securely delete file %s", p)
        return False


def delete_session(db: VinxaDatabase, session_id: str, force: bool = False) -> bool:
    """Permanently delete a session: zero audio, delete DB row, optimize FTS5, vacuum."""
    session = db.get_session(session_id)
    if session is None:
        return False
    if session.get("ended_at") is None and not force:
        logger.warning("Refusing to delete active recording session %s", session_id)
        return False

    audio_path = session.get("audio_path")
    if audio_path:
        p = Path(audio_path)
        secure_delete_file(p)
        # Also clean up legacy TalkTrack session directory if it only held this recording
        if p.parent.name.startswith("recording_"):
            for extra in p.parent.glob("*"):
                if extra.is_file():
                    secure_delete_file(extra)
            try:
                p.parent.rmdir()
            except OSError:
                pass

    with db._lock:
        db._conn.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
        db._conn.commit()
        try:
            db._conn.execute(
                "INSERT INTO segments_fts(segments_fts) VALUES('optimize')"
            )
            db._conn.execute("PRAGMA wal_checkpoint(TRUNCATE)")
            page_count = db._conn.execute("PRAGMA page_count").fetchone()[0]
            freelist_count = db._conn.execute("PRAGMA freelist_count").fetchone()[0]
            if page_count > 0 and (freelist_count / page_count) > 0.20:
                db._conn.execute("VACUUM")
        except Exception:
            logger.exception("Post-delete DB maintenance failed for %s", session_id)

    return True


def delete_all_data(db: VinxaDatabase, data_dir: Path | str):
    """Zero and remove all audio, database files, and logs."""
    data_path = Path(data_dir)
    audio_dir = data_path / "audio"
    if audio_dir.exists():
        for f in audio_dir.rglob("*"):
            if f.is_file():
                secure_delete_file(f)

    db_path = db.db_path
    db.close()

    for suffix in ("", "-wal", "-shm"):
        candidate = Path(str(db_path) + suffix)
        if candidate.exists():
            secure_delete_file(candidate)

    # Remove logs if present
    for log_dir in (data_path, Path.home() / ".talktrack"):
        if log_dir.exists():
            for log_file in log_dir.glob("*.log*"):
                try:
                    log_file.unlink()
                except OSError:
                    pass
            # Also remove legacy settings.json if present
            settings_file = log_dir / "settings.json"
            if settings_file.exists():
                secure_delete_file(settings_file)


def auto_delete_expired(db: VinxaDatabase, retention_days: int) -> int:
    """Delete sessions older than retention_days. Returns count deleted."""
    if retention_days <= 0:
        return 0
    expired_ids = db.get_sessions_older_than(retention_days)
    deleted = 0
    for sid in expired_ids:
        if delete_session(db, sid):
            deleted += 1
    return deleted
