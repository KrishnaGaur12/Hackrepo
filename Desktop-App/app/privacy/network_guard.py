"""Network Guard for Offline Mode (05-PRIVACY-AND-CONSENT.md & Add-on A-01)."""
import logging
import urllib.parse
import urllib.request

logger = logging.getLogger(__name__)


class OfflineBlockedError(RuntimeError):
    """Raised when an outbound request is blocked by Offline Mode."""


class NetworkGuard:
    """Enforces Offline Mode and tracks blocked requests and bytes sent."""

    def __init__(self, offline_mode: bool = True):
        self.offline_mode = offline_mode
        self.blocked_requests = 0
        self.bytes_sent = 0
        self.last_probe_result = "Not probed yet"

    def set_offline_mode(self, enabled: bool):
        self.offline_mode = bool(enabled)

    def is_url_allowed(self, url: str) -> bool:
        if not self.offline_mode:
            return True
        parsed = urllib.parse.urlparse(url)
        if parsed.scheme in ("file", ""):
            return True
        host = (parsed.hostname or "").lower()
        return host in ("127.0.0.1", "localhost", "::1")

    def request(self, url: str, data: bytes | None = None, headers: dict | None = None,
                timeout: float = 5.0) -> bytes:
        """Perform an HTTP request routed through the NetworkGuard."""
        if not self.is_url_allowed(url):
            self.blocked_requests += 1
            logger.info("NetworkGuard blocked outbound request to %s", url)
            raise OfflineBlockedError(f"Blocked by Offline Mode: {url}")

        req = urllib.request.Request(url, data=data, headers=headers or {})
        if data:
            self.bytes_sent += len(data)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read()

    def probe_egress(self) -> tuple[bool, str]:
        """Addon A-01: test that outbound egress is blocked when Offline Mode is ON."""
        try:
            self.request("https://example.com", timeout=2.0)
            self.last_probe_result = "Online (egress allowed)"
            return False, self.last_probe_result
        except OfflineBlockedError:
            self.last_probe_result = "Verified: no egress (blocked)"
            return True, self.last_probe_result
        except Exception as exc:
            self.last_probe_result = f"No network ({type(exc).__name__})"
            return True, self.last_probe_result
