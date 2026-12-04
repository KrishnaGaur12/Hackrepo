"""Generate styled PDF documents containing meeting summary + complete transcript."""
from datetime import datetime
from html import escape
from pathlib import Path

from PyQt6.QtGui import QTextDocument
from PyQt6.QtPrintSupport import QPrinter


def _fmt_ms(ms: int) -> str:
    sec = max(0, int(ms // 1000))
    m, s = divmod(sec, 60)
    return f"{m:02d}:{s:02d}"


def _fmt_dur(ms: int | None) -> str:
    if not ms:
        return "0:00"
    sec = max(0, int(ms // 1000))
    h, rem = divmod(sec, 3600)
    m, s = divmod(rem, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


def _summary_md_to_html(summary_md: str) -> str:
    lines_html = []
    for raw in (summary_md or "").splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("## "):
            lines_html.append(f"<h3 style='color:#1e40af;margin:10px 0 4px 0;'>{escape(line[3:])}</h3>")
        elif line.startswith("# "):
            lines_html.append(f"<h2 style='color:#1e3a8a;margin:12px 0 6px 0;'>{escape(line[2:])}</h2>")
        elif line.startswith("- "):
            lines_html.append(f"<div style='margin:2px 0 2px 14px;'>• {escape(line[2:])}</div>")
        else:
            lines_html.append(f"<p style='margin:4px 0;'>{escape(line)}</p>")
    return "".join(lines_html) or "<p>No summary available.</p>"


def export_session_pdf(session: dict, summary_md: str, out_path: Path | str) -> Path:
    """Render a meeting session's summary and full transcript to a PDF file."""
    target = Path(out_path)
    target.parent.mkdir(parents=True, exist_ok=True)

    title = escape(session.get("title") or "Meeting Transcript")
    started_ms = session.get("started_at") or 0
    dt_str = datetime.fromtimestamp(started_ms / 1000.0).strftime("%Y-%m-%d %H:%M") if started_ms else "Unknown"
    dur_str = _fmt_dur(session.get("duration_ms"))
    model_str = escape(str(session.get("model") or "base.en"))
    mode_str = "Offline (Local)" if session.get("offline", 1) else "Online"
    consent_str = escape(str(session.get("consent_method") or "none"))

    summary_html = _summary_md_to_html(summary_md)

    seg_rows = []
    for seg in session.get("segments", []):
        is_you = seg.get("speaker") == "you"
        spk = "You" if is_you else "Remote"
        spk_color = "#1d4ed8" if is_you else "#0f766e"
        ts = _fmt_ms(seg.get("t_start_ms", 0))
        txt = escape(seg.get("text") or "")
        seg_rows.append(
            f"<div style='margin-bottom:6px;'>"
            f"<span style='color:#6b7280;font-size:9pt;'>[{ts}]</span> "
            f"<b style='color:{spk_color};'>{spk}:</b> "
            f"<span>{txt}</span>"
            f"</div>"
        )
    transcript_html = "".join(seg_rows) or "<p style='color:#6b7280;'>No transcript segments recorded.</p>"

    html = f"""
    <html>
    <body style="font-family: 'Segoe UI', Arial, sans-serif; font-size: 10.5pt; color: #111827; line-height: 1.45;">
      <div style="border-bottom: 2px solid #2563eb; padding-bottom: 8px; margin-bottom: 14px;">
        <h1 style="margin: 0; font-size: 18pt; color: #111827;">{title}</h1>
        <div style="color: #4b5563; font-size: 9.5pt; margin-top: 4px;">
          <b>Date:</b> {dt_str} &nbsp;|&nbsp;
          <b>Duration:</b> {dur_str} &nbsp;|&nbsp;
          <b>Model:</b> {model_str} &nbsp;|&nbsp;
          <b>Mode:</b> {mode_str} &nbsp;|&nbsp;
          <b>Consent:</b> {consent_str}
        </div>
      </div>

      <div style="background-color: #f3f4f6; padding: 10px 14px; border-radius: 6px; margin-bottom: 16px;">
        <h2 style="margin: 0 0 6px 0; font-size: 13pt; color: #111827;">Meeting Summary</h2>
        {summary_html}
      </div>

      <h2 style="font-size: 13pt; color: #111827; border-bottom: 1px solid #d1d5db; padding-bottom: 4px;">
        Complete Transcript
      </h2>
      {transcript_html}
    </body>
    </html>
    """

    printer = QPrinter(QPrinter.PrinterMode.HighResolution)
    printer.setOutputFormat(QPrinter.OutputFormat.PdfFormat)
    printer.setOutputFileName(str(target))

    doc = QTextDocument()
    doc.setHtml(html)
    doc.print(printer)
    return target
