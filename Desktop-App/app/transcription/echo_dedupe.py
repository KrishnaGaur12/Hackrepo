"""Hallucination guards and Echo Dedupe matching 03-AUDIO-AND-STT-PIPELINE.md §3 & §5."""
from collections import deque
from difflib import SequenceMatcher
import re

HALLUCINATION_BLOCKLIST = {
    "thank you",
    "thank you.",
    "thanks for watching",
    "thanks for watching.",
    "thank you for watching",
    "thank you for watching.",
    "thanks for listening",
    "bye",
    "you",
    "...",
    "♪",
    "[music]",
    "(music)",
    "[silence]",
    "[blank_audio]",
}


def normalize_text(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r"[^\w\s]", "", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def is_hallucination(text: str, duration_ms: int, mean_rms: float) -> bool:
    """Filter out common Whisper hallucinations on short/quiet chunks."""
    cleaned = text.strip()
    if not cleaned:
        return True
    if mean_rms < 0.0008:
        return True
    norm = cleaned.lower()
    if (duration_ms < 1200 or mean_rms < 0.003) and (
        norm in HALLUCINATION_BLOCKLIST
        or (norm.startswith("[") and norm.endswith("]"))
        or (norm.startswith("(") and norm.endswith(")"))
    ):
        return True
    return False


def text_similarity(a: str, b: str) -> float:
    """Combined token Jaccard + SequenceMatcher similarity in [0, 1]."""
    na = normalize_text(a)
    nb = normalize_text(b)
    if not na or not nb:
        return 0.0
    if na == nb:
        return 1.0
    ta = set(na.split())
    tb = set(nb.split())
    jaccard = len(ta & tb) / max(1, len(ta | tb))
    seq = SequenceMatcher(None, na, nb).ratio()
    return max(jaccard, seq)


class EchoDedupe:
    """Drops 'you' segments that echo a 'remote' segment within ±1.5 s."""

    def __init__(self, window_ms: int = 1500, similarity_threshold: float = 0.80):
        self.window_ms = window_ms
        self.similarity_threshold = similarity_threshold
        self._recent_remote: deque[tuple[int, int, str]] = deque(maxlen=50)

    def record_remote(self, t_start_ms: int, t_end_ms: int, text: str):
        self._recent_remote.append((t_start_ms, t_end_ms, text))

    def is_echo(self, t_start_ms: int, t_end_ms: int, text: str) -> bool:
        """Return True if a 'you' segment duplicates a recent 'remote' segment."""
        for r_start, r_end, r_text in self._recent_remote:
            if (
                t_start_ms <= r_end + self.window_ms
                and t_end_ms >= r_start - self.window_ms
            ):
                if text_similarity(text, r_text) >= self.similarity_threshold:
                    return True
        return False

    def reset(self):
        self._recent_remote.clear()
