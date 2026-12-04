"""Generate styled PDF documents containing meeting summary + complete transcript."""
from datetime import datetime
from html import escape
from pathlib import Path

from PyQt6.QtCore import QMarginsF, QSizeF
from PyQt6.QtGui import QPageLayout, QPageSize, QTextDocument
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
            lines_html.append(
                f"<h3 style='color:#123524;margin:10px 0 4px 0;font-size:12pt;'>{escape(line[3:])}</h3>"
            )
        elif line.startswith("# "):
            lines_html.append(
                f"<h2 style='color:#1E1F1D;margin:12px 0 6px 0;font-size:14pt;'>{escape(line[2:])}</h2>"
            )
        elif line.startswith("- "):
            lines_html.append(f"<div style='margin:3px 0 3px 14px;'>• {escape(line[2:])}</div>")
        else:
            lines_html.append(f"<p style='margin:4px 0;'>{escape(line)}</p>")
    return "".join(lines_html) or "<p>No summary available.</p>"


def export_session_pdf(
    session: dict,
    summary_md: str,
    out_path: Path | str,
    meeting_type: str = "Corporate Meet",
) -> Path:
    """Render a meeting session's summary and full transcript to an A4 PDF file."""
    target = Path(out_path)
    if target.suffix.lower() != ".pdf":
        target = target.with_suffix(".pdf")
    target.parent.mkdir(parents=True, exist_ok=True)

    title = escape(session.get("title") or "Meeting Transcript")
    started_ms = session.get("started_at") or 0
    dt_str = (
        datetime.fromtimestamp(started_ms / 1000.0).strftime("%Y-%m-%d %H:%M")
        if started_ms
        else "Unknown"
    )
    dur_str = _fmt_dur(session.get("duration_ms"))
    model_str = escape(str(session.get("model") or "base.en"))
    mode_str = "Offline (Local)" if session.get("offline", 1) else "Online"
    consent_str = escape(str(session.get("consent_method") or "none"))

    summary_html = _summary_md_to_html(summary_md)

    seg_rows = []
    for seg in session.get("segments", []):
        is_you = seg.get("speaker") == "you"
        spk = "You" if is_you else "Remote"
        spk_color = "#123524" if is_you else "#6E6F6A"
        ts = _fmt_ms(seg.get("t_start_ms", 0))
        txt = escape(seg.get("text") or "")
        seg_rows.append(
            f"<p style='margin:4px 0 6px 0;'>"
            f"<span style='color:#6E6F6A;font-size:9pt;font-family:Consolas,monospace;'>[{ts}]</span> "
            f"<b style='color:{spk_color};'>{spk}:</b> "
            f"<span>{txt}</span>"
            f"</p>"
        )
    transcript_html = (
        "".join(seg_rows)
        or "<p style='color:#6E6F6A;'>No transcript segments recorded.</p>"
    )

    html = f"""
    <html>
    <body style="font-family: 'Segoe UI', Arial, sans-serif; font-size: 10.5pt; color: #1A1A1A; line-height: 1.5;">
      <div style="border-bottom: 2px solid #1E1F1D; padding-bottom: 8px; margin-bottom: 14px;">
        <h1 style="margin: 0; font-size: 18pt; color: #1E1F1D;">{title}</h1>
        <div style="color: #6E6F6A; font-size: 9.5pt; margin-top: 4px;">
          <b>Type:</b> {escape(meeting_type)} &nbsp;|&nbsp;
          <b>Date:</b> {dt_str} &nbsp;|&nbsp;
          <b>Duration:</b> {dur_str} &nbsp;|&nbsp;
          <b>Model:</b> {model_str} &nbsp;|&nbsp;
          <b>Mode:</b> {mode_str} &nbsp;|&nbsp;
          <b>Consent:</b> {consent_str}
        </div>
      </div>

      <div style="background-color: #F4F3EF; padding: 10px 14px; border-radius: 8px; margin-bottom: 16px;">
        <h2 style="margin: 0 0 6px 0; font-size: 13pt; color: #1E1F1D;">Minutes of Meeting (MOM) &amp; Summary</h2>
        {summary_html}
      </div>

      <h2 style="font-size: 13pt; color: #1E1F1D; border-bottom: 1px solid #DCDCD6; padding-bottom: 4px;">
        Complete Transcript
      </h2>
      {transcript_html}
    </body>
    </html>
    """

    printer = QPrinter(QPrinter.PrinterMode.ScreenResolution)
    printer.setOutputFormat(QPrinter.OutputFormat.PdfFormat)
    printer.setPageSize(QPageSize(QPageSize.PageSizeId.A4))
    printer.setPageMargins(QMarginsF(14, 14, 14, 14), QPageLayout.Unit.Millimeter)
    printer.setOutputFileName(str(target))

    doc = QTextDocument()
    doc.setPageSize(QSizeF(printer.pageRect(QPrinter.Unit.Point).size()))
    doc.setHtml(html)
    doc.print(printer)
    return target
