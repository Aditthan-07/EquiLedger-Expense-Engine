"""SQLite persistence layer for EquiLedger groups, expenses, splits, and activity."""

from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
import secrets
import sqlite3
from typing import Dict, List, Optional

from backend.app.money import SplitMode, compute_splits, get_currency


DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "equiledger.db"


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _new_id(prefix: str = "") -> str:
    token = secrets.token_urlsafe(8).replace("-", "").replace("_", "")[:10]
    return f"{prefix}{token}"


class EquiLedgerStore:
    """Thread-safe SQLite repository encapsulating integer-minor-unit trip ledgers."""

    def __init__(self, db_path: Path | str = DEFAULT_DB_PATH) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    @contextmanager
    def _connect(self):
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS groups (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    currency TEXT NOT NULL DEFAULT 'INR',
                    information TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS participants (
                    id TEXT PRIMARY KEY,
                    group_id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    upi_id TEXT NOT NULL DEFAULT '',
                    position INTEGER NOT NULL DEFAULT 0,
                    FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS expenses (
                    id TEXT PRIMARY KEY,
                    group_id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    expense_date TEXT NOT NULL,
                    amount_minor INTEGER NOT NULL,
                    category TEXT NOT NULL DEFAULT 'General',
                    paid_by_id TEXT NOT NULL,
                    split_mode TEXT NOT NULL DEFAULT 'EVENLY',
                    is_reimbursement INTEGER NOT NULL DEFAULT 0,
                    notes TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE,
                    FOREIGN KEY (paid_by_id) REFERENCES participants(id) ON DELETE RESTRICT
                );

                CREATE TABLE IF NOT EXISTS expense_splits (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    expense_id TEXT NOT NULL,
                    participant_id TEXT NOT NULL,
                    amount_minor INTEGER NOT NULL,
                    weight REAL NOT NULL DEFAULT 1.0,
                    FOREIGN KEY (expense_id) REFERENCES expenses(id) ON DELETE CASCADE,
                    FOREIGN KEY (participant_id) REFERENCES participants(id) ON DELETE RESTRICT
                );

                CREATE TABLE IF NOT EXISTS activity_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    group_id TEXT NOT NULL,
                    action TEXT NOT NULL,
                    summary TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
                );
                """
            )

    def _log(self, conn: sqlite3.Connection, group_id: str, action: str, summary: str) -> None:
        conn.execute(
            "INSERT INTO activity_logs (group_id, action, summary, created_at) VALUES (?, ?, ?, ?)",
            (group_id, action, summary, _utc_now_iso()),
        )

    def list_groups(self) -> List[dict]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT g.id, g.name, g.currency, g.information, g.created_at,
                       COUNT(DISTINCT p.id) AS participant_count,
                       COUNT(DISTINCT e.id) AS expense_count
                FROM groups g
                LEFT JOIN participants p ON p.group_id = g.id
                LEFT JOIN expenses e ON e.group_id = g.id
                GROUP BY g.id
                ORDER BY g.created_at DESC
                """
            ).fetchall()
            return [dict(r) for r in rows]

