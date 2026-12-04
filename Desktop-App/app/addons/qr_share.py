"""Local LAN HTTP server + QR Code generator to share meeting transcript & summarized PDF."""
import io
import secrets
import socket
import threading
from functools import partial
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


def get_lan_ip() -> str:
    """Return this laptop's LAN IP address (fallback 127.0.0.1)."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0.5)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        try:
            return socket.gethostbyname(socket.gethostname())
        except Exception:
            return "127.0.0.1"


def make_qr_png_bytes(url: str) -> bytes:
    """Generate a crisp QR code PNG as bytes for the given URL."""
    import qrcode
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=3,
    )
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#1E1F1D", back_color="#FAF8F4")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


class _ShareHandler(BaseHTTPRequestHandler):
    def __init__(self, store: dict, *args, **kwargs):
        self.store = store
        super().__init__(*args, **kwargs)

    def log_message(self, format, *args):
        pass  # Keep stdout/logs clean

    def do_GET(self):
        parts = [p for p in self.path.split("/") if p]
        if len(parts) >= 2 and parts[0] == "share" and parts[1] in self.store:
            entry = self.store[parts[1]]
            if len(parts) == 3 and parts[2] == "meeting.pdf":
                pdf_bytes = Path(entry["pdf_path"]).read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "application/pdf")
                self.send_header("Content-Disposition", 'attachment; filename="meeting-summary.pdf"')
                self.send_header("Content-Length", str(len(pdf_bytes)))
                self.end_headers()
                self.wfile.write(pdf_bytes)
                return

            html = entry["html"].encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            self.wfile.write(html)
            return

        self.send_response(404)
        self.end_headers()
        self.wfile.write(b"Not found")


class LocalShareServer:
    """Serves shared meeting pages & PDFs on the local network for QR scanning."""

    def __init__(self):
        self._store: dict[str, dict] = {}
        self._server: ThreadingHTTPServer | None = None
        self._port: int = 0

    def ensure_started(self) -> int:
        if self._server is not None:
            return self._port
        handler = partial(_ShareHandler, self._store)
        self._server = ThreadingHTTPServer(("0.0.0.0", 0), handler)
        self._port = self._server.server_address[1]
        t = threading.Thread(target=self._server.serve_forever, daemon=True)
        t.start()
        return self._port

    def publish_session(self, session: dict, mom_md: str, pdf_path: Path) -> str:
        port = self.ensure_started()
        token = secrets.token_urlsafe(8)
        title = escape(session.get("title") or "Meeting Transcript")

        seg_html = []
        for s in session.get("segments", []):
            sec = max(0, int(s.get("t_start_ms", 0) // 1000))
            ts = f"{sec // 60:02d}:{sec % 60:02d}"
            spk = "You" if s.get("speaker") == "you" else "Remote"
            color = "#123524" if s.get("speaker") == "you" else "#6E6F6A"
            seg_html.append(
                f"<div class='seg'><span class='ts'>[{ts}]</span> "
                f"<b style='color:{color};'>{spk}:</b> {escape(s.get('text') or '')}</div>"
            )

        mom_html = "<br>".join(escape(line) for line in (mom_md or "").splitlines())
        html = f"""<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title>
<style>
  body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#FAF8F4; color:#1A1A1A; max-width:760px; margin:24px auto; padding:0 16px; line-height:1.5; }}
  .card {{ background:#F4F3EF; border:1px solid #DCDCD6; border-radius:14px; padding:16px; margin-bottom:16px; }}
  .btn {{ display:inline-block; background:#123524; color:#8EEB6B; padding:10px 18px; border-radius:12px; text-decoration:none; font-weight:600; }}
  .seg {{ padding:6px 0; border-bottom:1px solid rgba(26,26,26,0.06); }}
  .ts {{ color:#6E6F6A; font-family:monospace; font-size:12px; }}
</style></head><body>
  <h1>{title}</h1>
  <p><a class="btn" href="/share/{token}/meeting.pdf">Download Summarized PDF</a></p>
  <div class="card"><h2>Minutes of Meeting (MOM)</h2><div>{mom_html}</div></div>
  <div class="card"><h2>Complete Transcript</h2>{"".join(seg_html) or "<p>No segments.</p>"}</div>
</body></html>"""

        self._store[token] = {"html": html, "pdf_path": str(pdf_path)}
        ip = get_lan_ip()
        return f"http://{ip}:{port}/share/{token}/"

    def stop(self):
        if self._server is not None:
            self._server.shutdown()
            self._server.server_close()
            self._server = None
