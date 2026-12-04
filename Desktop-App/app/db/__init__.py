"""SQLite + FTS5 persistence layer for Vinxa Desktop."""
from app.db.database import VinxaDatabase, get_vinxa_data_dir

__all__ = ["VinxaDatabase", "get_vinxa_data_dir"]
