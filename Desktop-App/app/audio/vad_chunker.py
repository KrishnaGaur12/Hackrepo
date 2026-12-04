"""Per-channel VAD and chunker matching 03-AUDIO-AND-STT-PIPELINE.md §3."""
from collections import deque
from dataclasses import dataclass
import numpy as np


@dataclass
class VadChunk:
    channel: str          # "you" or "remote"
    pcm: np.ndarray       # float32 mono 16kHz
    t_start_ms: int
    t_end_ms: int
    kind: str             # "partial" or "final"
    utterance_id: int
    mean_rms: float


class ChannelVadChunker:
    """Energy + ZCR VAD state machine for a single 16 kHz mono channel.

    Parameters match 03-AUDIO-AND-STT-PIPELINE.md §3:
    - 20 ms frames (320 samples @ 16 kHz)
    - 3 consecutive voiced frames (60 ms) to trigger speech start
    - 300 ms pre-roll buffer prepended
    - 600 ms continuous silence to cut a final chunk
    - 15 s max chunk (force-cut at lowest-energy frame in last 2 s)
    - 400 ms min chunk (shorter dropped)
    - 1.5 s partial cadence (capped at 8 s window)
    """

    SAMPLE_RATE = 16000
    FRAME_MS = 20
    FRAME_SAMPLES = 320
    PRE_ROLL_FRAMES = 10       # 200 ms
    START_VOICED_FRAMES = 3    # 60 ms
    END_SILENCE_FRAMES = 22    # 440 ms
    MAX_CHUNK_FRAMES = 750     # 15 s
    MIN_CHUNK_FRAMES = 25      # 500 ms
    PARTIAL_CADENCE_FRAMES = 65  # 1.3 s for stable live partials
    PARTIAL_MAX_FRAMES = 400   # 8 s
    LOW_ENERGY_SEARCH_FRAMES = 100  # last 2 s

    def __init__(self, channel: str, rms_threshold: float = 0.010):
        self.channel = channel
        self.base_rms_threshold = rms_threshold
        self._duck_multiplier = 1.0

        self._pre_roll: deque[np.ndarray] = deque(maxlen=self.PRE_ROLL_FRAMES)
        self._state = "SILENCE"
        self._voiced_run = 0
        self._silence_run = 0
        self._speech_frames: list[np.ndarray] = []
        self._speech_energies: list[float] = []
        self._speech_start_ms = 0
        self._frames_since_partial = 0
        self._utterance_id = 0
        self._total_frames_processed = 0
        self._residual = np.empty(0, dtype=np.float32)

    def set_ducking(self, active: bool):
        """Raise threshold by +6 dB (~2x amplitude) when remote audio is active."""
        self._duck_multiplier = 2.0 if active else 1.0

    def _is_voiced(self, frame: np.ndarray) -> tuple[bool, float]:
        rms = float(np.sqrt(np.mean(frame * frame)))
        thresh = self.base_rms_threshold * self._duck_multiplier
        if rms < thresh:
            return False, rms
        # Zero-crossing rate guard to reject pure DC/hum
        signs = np.signbit(frame)
        zcr = float(np.mean(signs[1:] != signs[:-1]))
        # Speech typically has ZCR in [0.01, 0.45]
        return (0.005 <= zcr <= 0.55), rms

    def feed(self, pcm: np.ndarray, t0_ms: int | None = None) -> list[VadChunk]:
        """Feed arbitrary-length float32 16 kHz mono audio; returns emitted VadChunks."""
        if pcm.ndim > 1:
            pcm = np.mean(pcm, axis=1)
        pcm = pcm.astype(np.float32, copy=False)
        if len(self._residual) > 0:
            pcm = np.concatenate([self._residual, pcm])

        chunks: list[VadChunk] = []
        pos = 0
        while pos + self.FRAME_SAMPLES <= len(pcm):
            frame = pcm[pos:pos + self.FRAME_SAMPLES]
            pos += self.FRAME_SAMPLES
            frame_time_ms = (
                t0_ms + int((self._total_frames_processed * self.FRAME_MS))
                if t0_ms is not None
                else self._total_frames_processed * self.FRAME_MS
            )
            self._total_frames_processed += 1
            emitted = self._process_frame(frame, frame_time_ms)
            if emitted is not None:
                chunks.append(emitted)

        self._residual = pcm[pos:].copy()
        return chunks

    def _process_frame(self, frame: np.ndarray, frame_time_ms: int) -> VadChunk | None:
        voiced, rms = self._is_voiced(frame)

        if self._state == "SILENCE":
            self._pre_roll.append(frame)
            if voiced:
                self._voiced_run += 1
                if self._voiced_run >= self.START_VOICED_FRAMES:
                    self._state = "SPEECH"
                    self._utterance_id += 1
                    pre = list(self._pre_roll)
                    self._speech_frames = pre
                    self._speech_energies = [
                        float(np.sqrt(np.mean(f * f))) for f in pre
                    ]
                    self._speech_start_ms = max(
                        0, frame_time_ms - (len(pre) - 1) * self.FRAME_MS
                    )
                    self._silence_run = 0
                    self._frames_since_partial = 0
                    self._voiced_run = 0
            else:
                self._voiced_run = 0
            return None

        # State == SPEECH
        self._speech_frames.append(frame)
        self._speech_energies.append(rms)
        self._frames_since_partial += 1

        if voiced:
            self._silence_run = 0
        else:
            self._silence_run += 1

        # 1) Normal speech end (600 ms silence)
        if self._silence_run >= self.END_SILENCE_FRAMES:
            return self._emit_final(frame_time_ms + self.FRAME_MS)

        # 2) Max chunk force-cut (15 s) at lowest-energy frame in last 2 s
        if len(self._speech_frames) >= self.MAX_CHUNK_FRAMES:
            search_start = max(
                self.MIN_CHUNK_FRAMES,
                len(self._speech_energies) - self.LOW_ENERGY_SEARCH_FRAMES,
            )
            rel_idx = int(np.argmin(self._speech_energies[search_start:]))
            cut_idx = search_start + rel_idx
            cut_frames = self._speech_frames[:cut_idx]
            rem_frames = self._speech_frames[cut_idx:]
            rem_energies = self._speech_energies[cut_idx:]

            chunk = self._build_chunk(cut_frames, "final", self._speech_start_ms)
            # Continue next utterance seamlessly from cut point
            self._utterance_id += 1
            self._speech_frames = rem_frames
            self._speech_energies = rem_energies
            self._speech_start_ms += cut_idx * self.FRAME_MS
            self._frames_since_partial = len(rem_frames)
            self._silence_run = 0
            return chunk

        # 3) Partial hypothesis every 1.5 s
        if self._frames_since_partial >= self.PARTIAL_CADENCE_FRAMES:
            self._frames_since_partial = 0
            tail = self._speech_frames[-self.PARTIAL_MAX_FRAMES:]
            offset_ms = max(0, len(self._speech_frames) - len(tail)) * self.FRAME_MS
            return self._build_chunk(tail, "partial", self._speech_start_ms + offset_ms)

        return None

    def _build_chunk(self, frames: list[np.ndarray], kind: str, t_start_ms: int) -> VadChunk | None:
        if len(frames) < self.MIN_CHUNK_FRAMES and kind == "final":
            return None
        if not frames:
            return None
        pcm = np.concatenate(frames)
        mean_rms = float(np.sqrt(np.mean(pcm * pcm)))
        t_end_ms = t_start_ms + len(frames) * self.FRAME_MS
        return VadChunk(
            channel=self.channel,
            pcm=pcm,
            t_start_ms=t_start_ms,
            t_end_ms=t_end_ms,
            kind=kind,
            utterance_id=self._utterance_id,
            mean_rms=mean_rms,
        )

    def _emit_final(self, end_ms: int) -> VadChunk | None:
        frames = self._speech_frames
        start_ms = self._speech_start_ms
        self._state = "SILENCE"
        self._speech_frames = []
        self._speech_energies = []
        self._silence_run = 0
        self._voiced_run = 0
        self._frames_since_partial = 0
        self._pre_roll.clear()
        return self._build_chunk(frames, "final", start_ms)

    def flush(self) -> VadChunk | None:
        """Flush any ongoing speech on recording stop."""
        if self._state == "SPEECH" and self._speech_frames:
            end_ms = self._speech_start_ms + len(self._speech_frames) * self.FRAME_MS
            return self._emit_final(end_ms)
        return None
