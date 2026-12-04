"""Vinxa Desktop Add-ons: A-01 Offline Probe, A-02 Meeting Auto-Detect, A-04 Summary & CRM."""
from app.addons.registry import (
    detect_active_meeting,
    extract_rule_based_summary,
    send_to_crm_mock,
    send_to_crm_webhook,
)

__all__ = [
    "detect_active_meeting",
    "extract_rule_based_summary",
    "send_to_crm_mock",
    "send_to_crm_webhook",
]
