"""Incremental stereo 16 kHz 16-bit WAV writer (L = You, R = Remote)."""
import logging
import os
import struct
import threading
from pathlib import Path
import numpy as np

logger = logging.getLogger(__name__)


class StereoWavWriter:
    """Writes L (mic/You) and R (system/Remote) channels to one stereo 16 kHz PCM16 WAV.

    Header sizes are patched on close (and crash-recoverable via repair_wav_header).
    """

    def __init__(self, path: Path | str, sample_rate: int = 16000):
        self.path = Path(path)
        self.sample_rate = sample_rate
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._mic_buf = np.empty(0, dtype=np.int16)
        self._sys_buf = np.empty(0, dtype=np.int16)
        self._data_bytes = 0
        self._closed = False
        self._file = open(self.path, "wb")
        self._write_header(0)

    def _write_header(self, data_bytes: int):
        num_channels = 2
        bits_per_sample = 16
        byte_rate = self.sample_rate * num_channels * bits_per_sample // 8
        block_align = num_channels * bits_per_sample // 8
        riff_size = 36 + data_bytes
        header = struct.pack(
            "<4sI4s4sIHHIIHH4sI",
            b"RIFF",
            riff_size,
            b"WAVE",
            b"fmt ",
            16,              # PCM chunk size
            1,               # PCM format
            num_channels,
            self.sample_rate,
            byte_rate,
            block_align,
            bits_per_sample,
            b"data",
            data_bytes,
        )
        self._file.seek(0)
        self._file.write(header)

    @staticmethod
    def _to_int16(chunk: np.ndarray) -> np.ndarray:
        if chunk.ndim > 1:
            chunk = np.mean(chunk, axis=1)
        if chunk.dtype == np.int16:
            return chunk
        clipped = np.clip(chunk, -1.0, 1.0)
        return (clipped * 32767.0).astype(np.int16)

    def write_mic(self, chunk: np.ndarray):
        pcm16 = self._to_int16(chunk)
        with self._lock:
            if self._closed:
                return
            self._mic_buf = np.concatenate([self._mic_buf, pcm16])
            self._flush_paired()

    def write_sys(self, chunk: np.ndarray):
        pcm16 = self._to_int16(chunk)
        with self._lock:
            if self._closed:
                return
            self._sys_buf = np.concatenate([self._sys_buf, pcm16])
            self._flush_paired()

    def _flush_paired(self):
        n = min(len(self._mic_buf), len(self._sys_buf))
        if n == 0:
            return
        stereo = np.empty(n * 2, dtype=np.int16)
        stereo[0::2] = self._mic_buf[:n]
        stereo[1::2] = self._sys_buf[:n]
        raw = stereo.tobytes()
        self._file.write(raw)
        self._data_bytes += len(raw)
        self._mic_buf = self._mic_buf[n:]
        self._sys_buf = self._sys_buf[n:]

    def close(self):
        with self._lock:
            if self._closed:
                return
            # Pad whichever buffer is shorter with zeros so no tail audio is lost
            n = max(len(self._mic_buf), len(self._sys_buf))
            if n > 0:
                if len(self._mic_buf) < n:
                    self._mic_buf = np.pad(self._mic_buf, (0, n - len(self._mic_buf)))
                if len(self._sys_buf) < n:
                    self._sys_buf = np.pad(self._sys_buf, (0, n - len(self._sys_buf)))
                self._flush_paired()
            self._file.flush()
            self._write_header(self._data_bytes)
            self._file.flush()
            os.fsync(self._file.fileno())
            self._file.close()
            self._closed = True
