"""Live STT priority queue worker using faster-whisper (local, offline-capable)."""
import heapq
import logging
import queue
import threading
import time
from dataclasses import dataclass, field

from PyQt6.QtCore import QObject, pyqtSignal

from app.audio.vad_chunker import VadChunk
from app.transcription.echo_dedupe import EchoDedupe, is_hallucination

logger = logging.getLogger(__name__)


_LIVE_MODEL_CACHE = {}
_LIVE_MODEL_LOCK = threading.Lock()


def preload_live_model(model_size: str = "base.en", device: str = "cpu", offline_only: bool = True):
    """Preload and cache WhisperModel so recording starts with zero model-load delay."""
    from faster_whisper import WhisperModel
    compute_type = "int8" if device == "cpu" else "float16"
    key = (model_size, device, compute_type)
    with _LIVE_MODEL_LOCK:
        if key in _LIVE_MODEL_CACHE:
            return _LIVE_MODEL_CACHE[key], model_size
        try:
            m = WhisperModel(model_size, device=device, compute_type=compute_type, local_files_only=True)
            _LIVE_MODEL_CACHE[key] = m
            return m, model_size
        except Exception:
            try:
                m = WhisperModel("base.en", device=device, compute_type=compute_type, local_files_only=True)
                _LIVE_MODEL_CACHE[("base.en", device, compute_type)] = m
                return m, "base.en"
            except Exception:
                if offline_only:
                    raise RuntimeError(
                        f"Model '{model_size}' not cached locally and Offline Mode is ON."
                    )
                m = WhisperModel(model_size, device=device, compute_type=compute_type, local_files_only=False)
                _LIVE_MODEL_CACHE[key] = m
                return m, model_size


@dataclass(order=True)
class _PrioritizedJob:
    priority: int  # 0 = final, 1 = partial
    seq: int
    chunk: VadChunk = field(compare=False)


class LiveSttWorker(QObject):
    """Processes live VAD chunks in priority order (final > partial)."""

    partial_ready = pyqtSignal(str, int, int, str)       # channel, utt_id, t_start_ms, text
    final_ready = pyqtSignal(str, int, int, int, str, float)  # channel, utt_id, t0, t1, text, conf
    catching_up_changed = pyqtSignal(bool)
    echo_leak_detected = pyqtSignal()
    error_occurred = pyqtSignal(str)

    def __init__(self, model_size: str = "base.en", device: str = "cpu",
                 offline_only: bool = True, language: str | None = "en"):
        super().__init__()
        self.model_size = model_size
        self.device = device
        self.offline_only = offline_only
        self.language = language
        self._queue: queue.PriorityQueue[_PrioritizedJob] = queue.PriorityQueue()
        self._seq = 0
        self._lock = threading.Lock()
        self._running = False
        self._thread: threading.Thread | None = None
        self._model = None
        self._echo_dedupe = EchoDedupe()
        self._prompts = {"you": "", "remote": ""}
        self._last_final_time = {"you": 0.0, "remote": 0.0}
        self._last_final_text = {"you": "", "remote": ""}
        self._partials_disabled = False
        self._latest_partial_seq: dict[tuple[str, int], int] = {}
        self._leak_warned = False

    def start(self):
        if self._running:
            return
        self._running = True
        self._echo_dedupe.reset()
        self._prompts = {"you": "", "remote": ""}
        self._last_final_text = {"you": "", "remote": ""}
        self._leak_warned = False
        self._thread = threading.Thread(target=self._run_loop, daemon=True)
        self._thread.start()

    def stop(self, drain_timeout_s: float = 8.0):
        """Drain remaining final jobs (max drain_timeout_s) then stop."""
        if not self._running:
            return
        deadline = time.monotonic() + drain_timeout_s
        while not self._queue.empty() and time.monotonic() < deadline:
            time.sleep(0.05)
        self._running = False
        # Wake queue
        self._queue.put(_PrioritizedJob(99, 999999999, None))  # type: ignore
        if self._thread is not None:
            self._thread.join(timeout=2.0)
            self._thread = None

    def enqueue(self, chunk: VadChunk):
        if not self._running:
            return
        if chunk.mean_rms < 0.0008:
            return
        if chunk.kind == "partial" and self._partials_disabled:
            return

        with self._lock:
            self._seq += 1
            seq = self._seq
            prio = 0 if chunk.kind == "final" else 1
            if chunk.kind == "partial":
                self._latest_partial_seq[(chunk.channel, chunk.utterance_id)] = seq
            self._queue.put(_PrioritizedJob(prio, seq, chunk))

            # Check final queue depth
            final_depth = sum(
                1 for item in list(self._queue.queue)
                if item.priority == 0
            )
            if final_depth > 3 and not self._partials_disabled:
                self._partials_disabled = True
                self.catching_up_changed.emit(True)
            elif final_depth <= 1 and self._partials_disabled:
                self._partials_disabled = False
                self.catching_up_changed.emit(False)

    def _ensure_model(self):
        if self._model is not None:
            return self._model
        self._model, resolved = preload_live_model(
            self.model_size, self.device, self.offline_only
        )
        self.model_size = resolved
        return self._model

    def _run_loop(self):
        try:
            self._ensure_model()
        except Exception as e:
            logger.exception("LiveSttWorker failed to load model")
            self.error_occurred.emit(str(e))
            return

        while self._running:
            try:
                job = self._queue.get(timeout=0.2)
            except queue.Empty:
                continue

            if job.chunk is None:
                break

            chunk = job.chunk
            # Drop stale partial if a newer partial exists for the same utterance
            if chunk.kind == "partial":
                with self._lock:
                    latest = self._latest_partial_seq.get((chunk.channel, chunk.utterance_id), 0)
                if job.seq < latest:
                    continue

            try:
                self._process_chunk(chunk)
            except Exception as e:
                logger.exception("STT inference error on %s", chunk.channel)
                self.error_occurred.emit(str(e))

    def _process_chunk(self, chunk: VadChunk):
        model = self._ensure_model()
        now = time.monotonic()
        # Clear context prompt after 30 s silence on that channel
        if now - self._last_final_time.get(chunk.channel, 0.0) > 30.0:
            self._prompts[chunk.channel] = ""

        lang_arg = None if (not self.language or self.language == "auto") else self.language
        segments, _ = model.transcribe(
            chunk.pcm,
            language=lang_arg,
            temperature=0.0,
            beam_size=5,
            suppress_blank=True,
            no_speech_threshold=0.45,
            compression_ratio_threshold=1.8,
            log_prob_threshold=-0.75,
            condition_on_previous_text=False,
            repetition_penalty=1.15,
            no_repeat_ngram_size=4,
            vad_filter=True,
            vad_parameters=dict(
                threshold=0.55,
                min_speech_duration_ms=250,
                min_silence_duration_ms=250,
                speech_pad_ms=120,
            ),
        )
        segs = list(segments)
        # Drop low-confidence / high-no-speech-probability segments (vague context)
        segs = [
            s for s in segs
            if getattr(s, "no_speech_prob", 0.0) <= 0.55
            and getattr(s, "avg_logprob", 0.0) >= -0.85
        ]
        # Deduplicate repeated consecutive segments inside the same chunk
        deduped_texts = []
        for s in segs:
            t = s.text.strip()
            if not t:
                continue
            if deduped_texts and t.lower() == deduped_texts[-1].lower():
                continue
            deduped_texts.append(t)
        text = " ".join(deduped_texts).strip()
        duration_ms = chunk.t_end_ms - chunk.t_start_ms

        if is_hallucination(text, duration_ms, chunk.mean_rms):
            return

        if chunk.kind == "partial":
            logger.info("LiveSTT partial [%s]: %s", chunk.channel, text[:60])
            self.partial_ready.emit(chunk.channel, chunk.utterance_id, chunk.t_start_ms, text)
            return

        # Drop exact back-to-back repeat on same channel within 8 seconds
        prev_txt = self._last_final_text.get(chunk.channel, "")
        if (
            prev_txt
            and text.lower() == prev_txt.lower()
            and (now - self._last_final_time.get(chunk.channel, 0.0)) < 8.0
        ):
            return

        # Final segment
        if chunk.channel == "remote":
            self._echo_dedupe.record_remote(chunk.t_start_ms, chunk.t_end_ms, text)
        elif chunk.channel == "you":
            if self._echo_dedupe.is_echo(chunk.t_start_ms, chunk.t_end_ms, text):
                logger.info("EchoDedupe dropped duplicate 'you' segment: %s", text[:40])
                if not self._leak_warned:
                    self._leak_warned = True
                    self.echo_leak_detected.emit()
                return

        self._last_final_time[chunk.channel] = now
        self._last_final_text[chunk.channel] = text
        conf = float(segs[0].avg_logprob) if segs else 0.0
        logger.info("LiveSTT final [%s]: %s", chunk.channel, text[:60])
        self.final_ready.emit(
            chunk.channel,
            chunk.utterance_id,
            chunk.t_start_ms,
            chunk.t_end_ms,
            text,
            conf,
        )
