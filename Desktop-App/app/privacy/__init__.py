"""Privacy, permanent deletion, and offline network guard for Vinxa Desktop."""
from app.privacy.deletion import (
    delete_session,
    delete_all_data,
    auto_delete_expired,
    secure_delete_file,
)
from app.privacy.network_guard import NetworkGuard

__all__ = [
    "delete_session",
    "delete_all_data",
    "auto_delete_expired",
    "secure_delete_file",
    "NetworkGuard",
]
