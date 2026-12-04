"""SQLite + FTS5 database implementation matching 02-ARCHITECTURE.md §7."""
import json
import logging
import os
import re
import sqlite3
import struct
import threading
import time
from pathlib import Path

logger = logging.getLogger(__name__)

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS sessions (
  id            TEXT PRIMARY KEY,
  title         TEXT,
  started_at    INTEGER NOT NULL,
  ended_at      INTEGER,
  duration_ms   INTEGER,
  audio_path    TEXT,
  model         TEXT,
  offline       INTEGER NOT NULL DEFAULT 1,
  detected_app  TEXT,
  recovered     INTEGER NOT NULL DEFAULT 0,
  summary       TEXT,
  meta_json     TEXT
);

CREATE TABLE IF NOT EXISTS segments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id  TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  speaker     TEXT NOT NULL CHECK (speaker IN ('you','remote')),
  t_start_ms  INTEGER NOT NULL,
  t_end_ms    INTEGER NOT NULL,
  text        TEXT NOT NULL,
  confidence  REAL
);
CREATE INDEX IF NOT EXISTS idx_segments_session_time ON segments(session_id, t_start_ms);

CREATE VIRTUAL TABLE IF NOT EXISTS segments_fts USING fts5(
  text, content='segments', content_rowid='id', tokenize='porter unicode61'
);

CREATE TRIGGER IF NOT EXISTS seg_ai AFTER INSERT ON segments BEGIN
  INSERT INTO segments_fts(rowid, text) VALUES (new.id, new.text);
END;
CREATE TRIGGER IF NOT EXISTS seg_ad AFTER DELETE ON segments BEGIN
  INSERT INTO segments_fts(segments_fts, rowid, text) VALUES('delete', old.id, old.text);
END;
CREATE TRIGGER IF NOT EXISTS seg_au AFTER UPDATE ON segments BEGIN
  INSERT INTO segments_fts(segments_fts, rowid, text) VALUES('delete', old.id, old.text);
  INSERT INTO segments_fts(rowid, text) VALUES (new.id, new.text);
END;

CREATE TABLE IF NOT EXISTS consent_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  at         INTEGER NOT NULL,
  method     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schema_migrations (
  version    INTEGER PRIMARY KEY,
  applied_at INTEGER NOT NULL
);
"""


def get_vinxa_data_dir() -> Path:
    """Return %APPDATA%/Vinxa, falling back to local workspace vinxa_data if needed."""
    appdata = os.environ.get("APPDATA")
    candidates = [
        Path(appdata) / "Vinxa" if appdata else Path.home() / ".vinxa",
        Path(__file__).resolve().parent.parent.parent / "vinxa_data",
    ]
    for base in candidates:
        try:
            base.mkdir(parents=True, exist_ok=True)
            (base / "audio").mkdir(parents=True, exist_ok=True)
            (base / "models").mkdir(parents=True, exist_ok=True)
            return base
        except OSError:
            continue
    raise PermissionError("Could not create Vinxa data directory")


def repair_wav_header(wav_path: Path) -> bool:
    """Repair RIFF/data chunk sizes of an unclosed WAV file from its byte length."""
    try:
        if not wav_path.exists():
            return False
        size = wav_path.stat().st_size
        if size < 44:
            return False
        with open(wav_path, "r+b") as f:
            header = f.read(44)
            if header[:4] != b"RIFF" or header[8:12] != b"WAVE":
                return False
            riff_size = size - 8
            data_size = size - 44
            f.seek(4)
            f.write(struct.pack("<I", riff_size))
            f.seek(40)
            f.write(struct.pack("<I", data_size))
            f.flush()
            os.fsync(f.fileno())
        return True
    except OSError:
        logger.exception("Failed to repair WAV header for %s", wav_path)
        return False


def _sanitize_fts_query(raw: str) -> str:
    """Allow FTS5 phrases ("..."), prefix (word*), and plain words safely."""
    q = raw.strip()
    if not q:
        return ""
    # If user wrote quotes or prefix operator, try to preserve valid FTS5 syntax
    # while stripping unbalanced quotes or stray FTS special chars.
    if q.count('"') % 2 != 0:
        q = q.replace('"', " ")
    # Tokenize keeping quoted phrases and word* prefixes
    tokens = re.findall(r'"[^"]+"|[\w]+[*]?', q)
    if not tokens:
        return ""
    return " ".join(tokens)


class VinxaDatabase:
    """Thread-safe SQLite + FTS5 database handle for Vinxa Desktop."""

    def __init__(self, db_path: Path | str | None = None):
        if db_path is None:
            db_path = get_vinxa_data_dir() / "vinxa.db"
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(
            str(self.db_path),
            check_same_thread=False,
            timeout=15.0,
        )
        self._conn.row_factory = sqlite3.Row
        self._init_pragmas_and_schema()

    def _init_pragmas_and_schema(self):
        with self._lock:
            self._conn.execute("PRAGMA journal_mode=WAL;")
            self._conn.execute("PRAGMA foreign_keys=ON;")
            self._conn.execute("PRAGMA secure_delete=ON;")
            self._conn.executescript(SCHEMA_SQL)
            cur = self._conn.execute(
                "SELECT 1 FROM schema_migrations WHERE version = 1"
            )
            if cur.fetchone() is None:
                self._conn.execute(
                    "INSERT INTO schema_migrations(version, applied_at) VALUES (1, ?)",
                    (int(time.time() * 1000),),
                )
            self._conn.commit()

    def close(self):
        with self._lock:
            if self._conn is not None:
                self._conn.close()
                self._conn = None

    def create_session(
        self,
        session_id: str,
        title: str,
        started_at_ms: int,
        audio_path: str | None = None,
        model: str = "base.en",
        offline: bool = True,
        detected_app: str | None = None,
        meta: dict | None = None,
    ):
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO sessions(
                    id, title, started_at, audio_path, model, offline,
                    detected_app, recovered, meta_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
                """,
                (
                    session_id,
                    title,
                    int(started_at_ms),
                    audio_path,
                    model,
                    1 if offline else 0,
                    detected_app,
                    json.dumps(meta) if meta else None,
                ),
            )
            self._conn.commit()

    def finish_session(
        self,
        session_id: str,
        ended_at_ms: int,
        duration_ms: int,
        summary: str | None = None,
        audio_path: str | None = None,
    ):
        with self._lock:
            if audio_path is not None:
                self._conn.execute(
                    """
                    UPDATE sessions
                    SET ended_at = ?, duration_ms = ?, summary = COALESCE(?, summary),
                        audio_path = ?
                    WHERE id = ?
                    """,
                    (int(ended_at_ms), int(duration_ms), summary, audio_path, session_id),
                )
            else:
                self._conn.execute(
                    """
                    UPDATE sessions
                    SET ended_at = ?, duration_ms = ?, summary = COALESCE(?, summary)
                    WHERE id = ?
                    """,
                    (int(ended_at_ms), int(duration_ms), summary, session_id),
                )
            self._conn.commit()

    def update_session_summary(self, session_id: str, summary: str):
        with self._lock:
            self._conn.execute(
                "UPDATE sessions SET summary = ? WHERE id = ?",
                (summary, session_id),
            )
            self._conn.commit()

    def rename_session(self, session_id: str, title: str):
        with self._lock:
            self._conn.execute(
                "UPDATE sessions SET title = ? WHERE id = ?",
                (title, session_id),
            )
            self._conn.commit()

    def insert_segment(
        self,
        session_id: str,
        speaker: str,
        t_start_ms: int,
        t_end_ms: int,
        text: str,
        confidence: float | None = None,
    ) -> int:
        speaker_norm = "you" if speaker.lower() in ("you", "mic", "me") else "remote"
        with self._lock:
            cur = self._conn.execute(
                """
                INSERT INTO segments(session_id, speaker, t_start_ms, t_end_ms, text, confidence)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (session_id, speaker_norm, int(t_start_ms), int(t_end_ms), text, confidence),
            )
            self._conn.commit()
            return cur.lastrowid

    def update_segment_text(self, segment_id: int, text: str):
        with self._lock:
            self._conn.execute(
                "UPDATE segments SET text = ? WHERE id = ?",
                (text, int(segment_id)),
            )
            self._conn.commit()

    def log_consent(self, session_id: str, method: str):
        with self._lock:
            self._conn.execute(
                "INSERT INTO consent_log(session_id, at, method) VALUES (?, ?, ?)",
                (session_id, int(time.time() * 1000), method),
            )
            self._conn.commit()

    def get_consent_status(self, session_id: str) -> str | None:
        with self._lock:
            cur = self._conn.execute(
                "SELECT method FROM consent_log WHERE session_id = ? ORDER BY id DESC LIMIT 1",
                (session_id,),
            )
            row = cur.fetchone()
            return row["method"] if row else None

    def list_sessions(self, limit: int = 100, offset: int = 0) -> list[dict]:
        with self._lock:
            cur = self._conn.execute(
                """
                SELECT s.*,
                       (SELECT text FROM segments seg
                        WHERE seg.session_id = s.id
                        ORDER BY seg.t_start_ms ASC LIMIT 1) AS first_snippet,
                       (SELECT COUNT(*) FROM segments seg
                        WHERE seg.session_id = s.id) AS segment_count,
                       (SELECT method FROM consent_log cl
                        WHERE cl.session_id = s.id
                        ORDER BY cl.id DESC LIMIT 1) AS consent_method
                FROM sessions s
                ORDER BY s.started_at DESC
                LIMIT ? OFFSET ?
                """,
                (limit, offset),
            )
            return [dict(r) for r in cur.fetchall()]

    def get_session(self, session_id: str) -> dict | None:
        with self._lock:
            cur = self._conn.execute(
                "SELECT * FROM sessions WHERE id = ?", (session_id,)
            )
            row = cur.fetchone()
            if row is None:
                return None
            session = dict(row)
            seg_cur = self._conn.execute(
                """
                SELECT * FROM segments
                WHERE session_id = ?
                ORDER BY t_start_ms ASC, id ASC
                """,
                (session_id,),
            )
            session["segments"] = [dict(r) for r in seg_cur.fetchall()]
            session["consent_method"] = self.get_consent_status(session_id)
            return session

    def search_segments(
        self,
        query: str,
        speaker_filter: str | None = None,
        has_bookmarks: bool = False,
        limit: int = 50,
    ) -> list[dict]:
        """Full-text FTS5 search with <mark> highlighted snippets (< 200ms)."""
        fts_q = _sanitize_fts_query(query)
        with self._lock:
            if not fts_q and not has_bookmarks and not speaker_filter:
                return []

            params: list = []
            where_clauses = []
            if fts_q:
                where_clauses.append("segments_fts MATCH ?")
                params.append(fts_q)
            if speaker_filter in ("you", "remote"):
                where_clauses.append("s.speaker = ?")
                params.append(speaker_filter)
            if has_bookmarks:
                where_clauses.append("s.text LIKE '%★ bookmark%'")

            where_sql = " AND ".join(where_clauses)
            if fts_q:
                sql = f"""
                    SELECT s.id, s.session_id, s.speaker, s.t_start_ms, s.t_end_ms, s.text,
                           sess.title AS session_title, sess.started_at,
                           snippet(segments_fts, 0, '<mark>', '</mark>', '…', 12) AS snippet
                    FROM segments_fts
                    JOIN segments s ON s.id = segments_fts.rowid
                    JOIN sessions sess ON sess.id = s.session_id
                    WHERE {where_sql}
                    ORDER BY rank
                    LIMIT ?
                """
            else:
                sql = f"""
                    SELECT s.id, s.session_id, s.speaker, s.t_start_ms, s.t_end_ms, s.text,
                           sess.title AS session_title, sess.started_at,
                           s.text AS snippet
                    FROM segments s
                    JOIN sessions sess ON sess.id = s.session_id
                    WHERE {where_sql}
                    ORDER BY sess.started_at DESC, s.t_start_ms ASC
                    LIMIT ?
                """
            params.append(limit)
            try:
                cur = self._conn.execute(sql, params)
                return [dict(r) for r in cur.fetchall()]
            except sqlite3.OperationalError:
                # Fallback if FTS query syntax is invalid
                like_q = f"%{query.strip()}%"
                cur = self._conn.execute(
                    """
                    SELECT s.id, s.session_id, s.speaker, s.t_start_ms, s.t_end_ms, s.text,
                           sess.title AS session_title, sess.started_at,
                           s.text AS snippet
                    FROM segments s
                    JOIN sessions sess ON sess.id = s.session_id
                    WHERE s.text LIKE ?
                    ORDER BY sess.started_at DESC, s.t_start_ms ASC
                    LIMIT ?
                    """,
                    (like_q, limit),
                )
                return [dict(r) for r in cur.fetchall()]

    def recover_crashed_sessions(self) -> list[str]:
        """Mark unclosed sessions as recovered=1 and repair WAV headers."""
        recovered_ids = []
        with self._lock:
            cur = self._conn.execute(
                "SELECT id, audio_path, started_at FROM sessions WHERE ended_at IS NULL"
            )
            rows = cur.fetchall()
            for row in rows:
                sid = row["id"]
                audio_path = row["audio_path"]
                duration_ms = 0
                if audio_path:
                    p = Path(audio_path)
                    if p.exists():
                        repair_wav_header(p)
                        # 16 kHz stereo 16-bit = 64000 bytes/sec
                        data_bytes = max(0, p.stat().st_size - 44)
                        duration_ms = int((data_bytes / 64000.0) * 1000)
                ended_at = int(row["started_at"]) + duration_ms
                self._conn.execute(
                    """
                    UPDATE sessions
                    SET ended_at = ?, duration_ms = ?, recovered = 1
                    WHERE id = ?
                    """,
                    (ended_at, duration_ms, sid),
                )
                recovered_ids.append(sid)
            if recovered_ids:
                self._conn.commit()
        return recovered_ids

    def get_sessions_older_than(self, days: int) -> list[str]:
        cutoff_ms = int((time.time() - days * 86400) * 1000)
        with self._lock:
            cur = self._conn.execute(
                "SELECT id FROM sessions WHERE started_at < ? AND ended_at IS NOT NULL",
                (cutoff_ms,),
            )
            return [r["id"] for r in cur.fetchall()]

    def get_setting(self, key: str, default: str | None = None) -> str | None:
        with self._lock:
            cur = self._conn.execute(
                "SELECT value FROM settings WHERE key = ?", (key,)
            )
            row = cur.fetchone()
            return row["value"] if row else default

    def set_setting(self, key: str, value: str):
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO settings(key, value) VALUES (?, ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value
                """,
                (key, str(value)),
            )
            self._conn.commit()
