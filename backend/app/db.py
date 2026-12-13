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

    def create_group(
        self,
        name: str,
        currency: str,
        information: str,
        participants: List[dict],
    ) -> dict:
        spec = get_currency(currency)
        clean_name = name.strip()
        if not clean_name:
            raise ValueError("Group name cannot be empty")
        clean_parts = [
            {
                "name": str(p["name"]).strip(),
                "upi_id": str(p.get("upi_id") or "").strip(),
            }
            for p in participants
            if str(p.get("name") or "").strip()
        ]
        if not clean_parts:
            raise ValueError("Group must include at least one non-empty participant")

        group_id = _new_id("grp_")
        now = _utc_now_iso()
        with self._connect() as conn:
            conn.execute(
                "INSERT INTO groups (id, name, currency, information, created_at) VALUES (?, ?, ?, ?, ?)",
                (group_id, clean_name, spec.code, information.strip(), now),
            )
            for idx, part in enumerate(clean_parts):
                pid = _new_id("usr_")
                conn.execute(
                    "INSERT INTO participants (id, group_id, name, upi_id, position) VALUES (?, ?, ?, ?, ?)",
                    (pid, group_id, part["name"], part["upi_id"], idx),
                )
            self._log(conn, group_id, "GROUP_CREATED", f"Created group '{clean_name}' ({spec.code})")

        return self.get_group(group_id)

    def get_group(self, group_id: str) -> Optional[dict]:
        with self._connect() as conn:
            grp = conn.execute("SELECT * FROM groups WHERE id = ?", (group_id,)).fetchone()
            if not grp:
                return None
            parts = conn.execute(
                "SELECT id, group_id, name, upi_id, position FROM participants WHERE group_id = ? ORDER BY position ASC",
                (group_id,),
            ).fetchall()
            payer_refs = {
                r[0]
                for r in conn.execute(
                    "SELECT DISTINCT paid_by_id FROM expenses WHERE group_id = ?",
                    (group_id,),
                ).fetchall()
            }
            split_refs = {
                r[0]
                for r in conn.execute(
                    """
                    SELECT DISTINCT es.participant_id
                    FROM expense_splits es
                    JOIN expenses e ON e.id = es.expense_id
                    WHERE e.group_id = ?
                    """,
                    (group_id,),
                ).fetchall()
            }
            result = dict(grp)
            result["participants"] = [dict(p) for p in parts]
            result["referenced_participant_ids"] = sorted(payer_refs | split_refs)
            return result

    def update_group(
        self,
        group_id: str,
        name: str,
        currency: str,
        information: str,
        participants: List[dict],
    ) -> Optional[dict]:
        spec = get_currency(currency)
        clean_name = name.strip()
        if not clean_name:
            raise ValueError("Group name cannot be empty")

        incoming = [
            {
                "id": p.get("id"),
                "name": str(p.get("name") or "").strip(),
                "upi_id": str(p.get("upi_id") or "").strip(),
            }
            for p in participants
            if str(p.get("name") or "").strip()
        ]
        if not incoming:
            raise ValueError("Group must keep at least one participant")

        with self._connect() as conn:
            existing = conn.execute("SELECT * FROM groups WHERE id = ?", (group_id,)).fetchone()
            if not existing:
                return None

            existing_parts = {
                row["id"]: dict(row)
                for row in conn.execute("SELECT * FROM participants WHERE group_id = ?", (group_id,)).fetchall()
            }

            keep_ids = {p["id"] for p in incoming if p["id"] in existing_parts}
            to_delete = set(existing_parts.keys()) - keep_ids

            if to_delete:
                placeholders = ",".join("?" for _ in to_delete)
                ref_payer = conn.execute(
                    f"SELECT COUNT(*) FROM expenses WHERE group_id = ? AND paid_by_id IN ({placeholders})",
                    (group_id, *to_delete),
                ).fetchone()[0]
                ref_split = conn.execute(
                    f"""
                    SELECT COUNT(*) FROM expense_splits es
                    JOIN expenses e ON e.id = es.expense_id
                    WHERE e.group_id = ? AND es.participant_id IN ({placeholders})
                    """,
                    (group_id, *to_delete),
                ).fetchone()[0]
                if ref_payer > 0 or ref_split > 0:
                    raise ValueError("Cannot remove a participant who is referenced by existing expenses")

                conn.execute(
                    f"DELETE FROM participants WHERE group_id = ? AND id IN ({placeholders})",
                    (group_id, *to_delete),
                )

            for idx, item in enumerate(incoming):
                pid = item["id"]
                if pid and pid in existing_parts:
                    conn.execute(
                        "UPDATE participants SET name = ?, upi_id = ?, position = ? WHERE id = ? AND group_id = ?",
                        (item["name"], item["upi_id"], idx, pid, group_id),
                    )
                else:
                    new_pid = _new_id("usr_")
                    conn.execute(
                        "INSERT INTO participants (id, group_id, name, upi_id, position) VALUES (?, ?, ?, ?, ?)",
                        (new_pid, group_id, item["name"], item["upi_id"], idx),
                    )

            conn.execute(
                "UPDATE groups SET name = ?, currency = ?, information = ? WHERE id = ?",
                (clean_name, spec.code, information.strip(), group_id),
            )
            self._log(conn, group_id, "GROUP_UPDATED", f"Updated group '{clean_name}' settings")

        return self.get_group(group_id)

    def delete_group(self, group_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM groups WHERE id = ?", (group_id,))
            return cur.rowcount > 0

