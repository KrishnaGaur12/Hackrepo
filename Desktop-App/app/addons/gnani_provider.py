"""Optional Gnani Vachana (api.vachana.ai) Cloud STT (Prisma v3.0) & LLM (Evon v3.5).

Strict Offline Policy (05-PRIVACY-AND-CONSENT.md & 08 Addon A-01):
- Only active when Offline Mode is OFF and user has configured a Gnani API key.
- All requests are gated through NetworkGuard.
"""
import io
import json
import logging
import wave
import numpy as np

from app.privacy.network_guard import NetworkGuard, OfflineBlockedError

logger = logging.getLogger(__name__)

VACHANA_CHAT_URL = "https://api.vachana.ai/v1/chat/completions"


def _pcm_to_wav_bytes(pcm: np.ndarray, sample_rate: int = 16000) -> bytes:
    clipped = np.clip(pcm, -1.0, 1.0)
    pcm16 = (clipped * 32767.0).astype(np.int16)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm16.tobytes())
    return buf.getvalue()


class GnaniSttClient:
    """Wrapper around gnani-vachana GnaniSTTClient gated by NetworkGuard."""

    def __init__(self, api_key: str, guard: NetworkGuard, model: str = "prisma-v3.0"):
        self.api_key = api_key
        self.guard = guard
        self.model = model
        self._client = None

    def _get_client(self):
        if self._client is None:
            from gnani.stt import GnaniSTTClient
            self._client = GnaniSTTClient(api_key=self.api_key)
        return self._client

    def transcribe_pcm(self, pcm: np.ndarray, language_code: str = "indic-auto") -> str:
        if self.guard.offline_mode:
            raise OfflineBlockedError("Gnani STT blocked: Offline Mode is ON")
        if not self.api_key:
            raise RuntimeError("Gnani API key is not configured")

        wav_bytes = _pcm_to_wav_bytes(pcm, 16000)
        client = self._get_client()
        # Write temporary in-memory BytesIO or temp wav for SDK
        import os
        import tempfile
        tmp_path = None
        try:
            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
                tmp.write(wav_bytes)
                tmp_path = tmp.name
            result = client.transcribe(
                audio_file=tmp_path,
                model=self.model,
                language_code=language_code,
                output_style="codemix",
            )
        finally:
            if tmp_path and os.path.exists(tmp_path):
                try:
                    os.unlink(tmp_path)
                except OSError:
                    pass
        if isinstance(result, dict):
            return (result.get("transcript") or result.get("text") or "").strip()
        return str(getattr(result, "transcript", "") or "").strip()


def summarize_with_evon(
    transcript_text: str,
    api_key: str,
    guard: NetworkGuard,
    model: str = "evon-v3.5",
) -> str:
    """Summarize meeting transcript using Gnani Evon v3.5 Chat Completions API."""
    if not api_key:
        raise RuntimeError("Gnani API key is not configured")
    payload = {
        "model": model,
        "messages": [
            {
                "role": "system",
                "content": (
                    "You are a concise meeting assistant. Extract:\n"
                    "## Decisions\n## Action Items\n## Open Questions\n"
                    "Only include facts explicitly stated in the transcript."
                ),
            },
            {
                "role": "user",
                "content": f"Transcript:\n{transcript_text[:12000]}",
            },
        ],
        "temperature": 0.2,
        "max_tokens": 512,
        "reasoning_effort": "none",
    }
    raw = guard.request(
        VACHANA_CHAT_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "X-API-Key-ID": api_key,
        },
        timeout=20.0,
    )
    data = json.loads(raw.decode("utf-8"))
    return data["choices"][0]["message"]["content"].strip()
