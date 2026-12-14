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
                    recurrence TEXT NOT NULL DEFAULT 'none',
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
            cols = {row[1] for row in conn.execute("PRAGMA table_info(expenses)").fetchall()}
            if "recurrence" not in cols:
                conn.execute("ALTER TABLE expenses ADD COLUMN recurrence TEXT NOT NULL DEFAULT 'none'")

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

    def list_expenses(
        self,
        group_id: str,
        query: str = "",
        category: str = "",
        paid_by_id: str = "",
    ) -> List[dict]:
        q = query.strip().lower()
        cat_filter = category.strip().lower()
        payer_filter = paid_by_id.strip()
        with self._connect() as conn:
            exp_rows = conn.execute(
                """
                SELECT e.*, p.name AS paid_by_name
                FROM expenses e
                JOIN participants p ON p.id = e.paid_by_id
                WHERE e.group_id = ?
                ORDER BY e.expense_date DESC, e.created_at DESC
                """,
                (group_id,),
            ).fetchall()

            results = []
            for row in exp_rows:
                item = dict(row)
                item["is_reimbursement"] = bool(item["is_reimbursement"])
                if cat_filter and item["category"].lower() != cat_filter:
                    continue
                if payer_filter and item["paid_by_id"] != payer_filter:
                    continue

                split_rows = conn.execute(
                    """
                    SELECT es.participant_id, es.amount_minor, es.weight, p.name AS participant_name
                    FROM expense_splits es
                    JOIN participants p ON p.id = es.participant_id
                    WHERE es.expense_id = ?
                    ORDER BY p.position ASC
                    """,
                    (item["id"],),
                ).fetchall()
                item["splits"] = [dict(s) for s in split_rows]

                if q:
                    haystack = " ".join(
                        [item["title"], item["category"], item["notes"], item["paid_by_name"]]
                    ).lower()
                    if q not in haystack:
                        continue
                results.append(item)
            return results

    def add_expense(
        self,
        group_id: str,
        title: str,
        expense_date: str,
        amount_minor: int,
        category: str,
        paid_by_id: str,
        split_mode: SplitMode,
        splits: List[dict],
        is_reimbursement: bool = False,
        notes: str = "",
        recurrence: str = "none",
    ) -> dict:
        clean_title = title.strip()
        if not clean_title:
            raise ValueError("Expense title cannot be empty")

        with self._connect() as conn:
            grp = conn.execute("SELECT id FROM groups WHERE id = ?", (group_id,)).fetchone()
            if not grp:
                raise LookupError(f"Group '{group_id}' not found")

            valid_pids = {
                row["id"]
                for row in conn.execute("SELECT id FROM participants WHERE group_id = ?", (group_id,)).fetchall()
            }
            if paid_by_id not in valid_pids:
                raise ValueError("Payer is not a member of this group")

            allocs = [(s["participant_id"], float(s.get("weight", 1.0))) for s in splits]
            for pid, _ in allocs:
                if pid not in valid_pids:
                    raise ValueError(f"Split participant '{pid}' is not a member of this group")

            computed: Dict[str, int] = compute_splits(
                total_minor=amount_minor,
                split_mode=split_mode,
                allocations=allocs,
            )

            expense_id = _new_id("exp_")
            now = _utc_now_iso()
            conn.execute(
                """
                INSERT INTO expenses
                (id, group_id, title, expense_date, amount_minor, category, paid_by_id, split_mode, is_reimbursement, recurrence, notes, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    expense_id,
                    group_id,
                    clean_title,
                    expense_date,
                    int(amount_minor),
                    category.strip() or "General",
                    paid_by_id,
                    split_mode.value,
                    1 if is_reimbursement else 0,
                    recurrence if recurrence in {"none", "weekly", "monthly"} else "none",
                    notes.strip(),
                    now,
                ),
            )

            weight_by_pid = dict(allocs)
            for pid, share_minor in computed.items():
                conn.execute(
                    "INSERT INTO expense_splits (expense_id, participant_id, amount_minor, weight) VALUES (?, ?, ?, ?)",
                    (expense_id, pid, int(share_minor), float(weight_by_pid[pid])),
                )

            action = "REIMBURSEMENT_RECORDED" if is_reimbursement else "EXPENSE_ADDED"
            self._log(conn, group_id, action, f"{clean_title} ({split_mode.value})")

        return next(e for e in self.list_expenses(group_id) if e["id"] == expense_id)

    def update_expense(
        self,
        group_id: str,
        expense_id: str,
        title: str,
        expense_date: str,
        amount_minor: int,
        category: str,
        paid_by_id: str,
        split_mode: SplitMode,
        splits: List[dict],
        is_reimbursement: bool = False,
        notes: str = "",
        recurrence: str = "none",
    ) -> dict:
        clean_title = title.strip()
        if not clean_title:
            raise ValueError("Expense title cannot be empty")

        with self._connect() as conn:
            existing = conn.execute(
                "SELECT id FROM expenses WHERE id = ? AND group_id = ?",
                (expense_id, group_id),
            ).fetchone()
            if not existing:
                raise LookupError(f"Expense '{expense_id}' not found in group '{group_id}'")

            valid_pids = {
                row["id"]
                for row in conn.execute("SELECT id FROM participants WHERE group_id = ?", (group_id,)).fetchall()
            }
            if paid_by_id not in valid_pids:
                raise ValueError("Payer is not a member of this group")

            allocs = [(s["participant_id"], float(s.get("weight", 1.0))) for s in splits]
            for pid, _ in allocs:
                if pid not in valid_pids:
                    raise ValueError(f"Split participant '{pid}' is not a member of this group")

            computed: Dict[str, int] = compute_splits(
                total_minor=amount_minor,
                split_mode=split_mode,
                allocations=allocs,
            )

            conn.execute(
                """
                UPDATE expenses
                SET title = ?, expense_date = ?, amount_minor = ?, category = ?, paid_by_id = ?,
                    split_mode = ?, is_reimbursement = ?, recurrence = ?, notes = ?
                WHERE id = ? AND group_id = ?
                """,
                (
                    clean_title,
                    expense_date,
                    int(amount_minor),
                    category.strip() or "General",
                    paid_by_id,
                    split_mode.value,
                    1 if is_reimbursement else 0,
                    recurrence if recurrence in {"none", "weekly", "monthly"} else "none",
                    notes.strip(),
                    expense_id,
                    group_id,
                ),
            )
            conn.execute("DELETE FROM expense_splits WHERE expense_id = ?", (expense_id,))

            weight_by_pid = dict(allocs)
            for pid, share_minor in computed.items():
                conn.execute(
                    "INSERT INTO expense_splits (expense_id, participant_id, amount_minor, weight) VALUES (?, ?, ?, ?)",
                    (expense_id, pid, int(share_minor), float(weight_by_pid[pid])),
                )

            self._log(conn, group_id, "EXPENSE_UPDATED", f"Updated '{clean_title}' ({split_mode.value})")

        return next(e for e in self.list_expenses(group_id) if e["id"] == expense_id)

    def delete_expense(self, group_id: str, expense_id: str) -> bool:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT title FROM expenses WHERE id = ? AND group_id = ?",
                (expense_id, group_id),
            ).fetchone()
            if not row:
                return False
            conn.execute("DELETE FROM expenses WHERE id = ? AND group_id = ?", (expense_id, group_id))
            self._log(conn, group_id, "EXPENSE_DELETED", f"Removed '{row['title']}'")
            return True

    def list_activity(self, group_id: str, limit: int = 50) -> List[dict]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT id, group_id, action, summary, created_at FROM activity_logs WHERE group_id = ? ORDER BY id DESC LIMIT ?",
                (group_id, int(limit)),
            ).fetchall()
            return [dict(r) for r in rows]

    def import_group_snapshot(self, group_meta: dict, expenses: List[dict]) -> dict:
        """Restore a group and all its historical expenses from an exported JSON snapshot."""
        spec = get_currency(group_meta.get("currency", "INR"))
        clean_name = str(group_meta.get("name") or "").strip()
        if not clean_name:
            raise ValueError("Imported group name cannot be empty")

        raw_parts = [
            p for p in group_meta.get("participants", []) if str(p.get("name") or "").strip()
        ]
        if not raw_parts:
            raise ValueError("Imported snapshot must include at least one participant")

        group_id = _new_id("grp_")
        now = _utc_now_iso()
        id_map: Dict[str, str] = {}

        with self._connect() as conn:
            conn.execute(
                "INSERT INTO groups (id, name, currency, information, created_at) VALUES (?, ?, ?, ?, ?)",
                (group_id, clean_name, spec.code, str(group_meta.get("information") or "").strip(), now),
            )
            for idx, part in enumerate(raw_parts):
                new_pid = _new_id("usr_")
                old_pid = str(part.get("id") or f"idx_{idx}")
                id_map[old_pid] = new_pid
                conn.execute(
                    "INSERT INTO participants (id, group_id, name, upi_id, position) VALUES (?, ?, ?, ?, ?)",
                    (new_pid, group_id, str(part["name"]).strip(), str(part.get("upi_id") or "").strip(), idx),
                )

            for exp in expenses:
                old_payer = str(exp["paid_by_id"])
                if old_payer not in id_map:
                    raise ValueError(f"Imported expense payer '{old_payer}' not found in participants")
                remapped_allocs = []
                for s in exp.get("splits", []):
                    old_sid = str(s["participant_id"])
                    if old_sid not in id_map:
                        raise ValueError(f"Imported split participant '{old_sid}' not found in participants")
                    remapped_allocs.append((id_map[old_sid], float(s.get("weight", 1.0))))

                mode = SplitMode(exp["split_mode"])
                computed = compute_splits(
                    total_minor=int(exp["amount_minor"]),
                    split_mode=mode,
                    allocations=remapped_allocs,
                )
                eid = _new_id("exp_")
                conn.execute(
                    """
                    INSERT INTO expenses
                    (id, group_id, title, expense_date, amount_minor, category, paid_by_id, split_mode, is_reimbursement, recurrence, notes, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        eid,
                        group_id,
                        str(exp["title"]).strip(),
                        str(exp["expense_date"]),
                        int(exp["amount_minor"]),
                        str(exp.get("category") or "General").strip() or "General",
                        id_map[old_payer],
                        mode.value,
                        1 if exp.get("is_reimbursement") else 0,
                        str(exp.get("recurrence") or "none") if str(exp.get("recurrence") or "none") in {"none", "weekly", "monthly"} else "none",
                        str(exp.get("notes") or "").strip(),
                        now,
                    ),
                )
                weight_by_pid = dict(remapped_allocs)
                for pid, share_minor in computed.items():
                    conn.execute(
                        "INSERT INTO expense_splits (expense_id, participant_id, amount_minor, weight) VALUES (?, ?, ?, ?)",
                        (eid, pid, int(share_minor), float(weight_by_pid[pid])),
                    )

            self._log(
                conn,
                group_id,
                "GROUP_IMPORTED",
                f"Imported '{clean_name}' with {len(expenses)} expenses",
            )

        return self.get_group(group_id)

    def seed_demo_group(self) -> Optional[dict]:
        """Seed an initial 'Goa planning' demo group when the database is empty."""
        if self.list_groups():
            return None

        grp = self.create_group(
            name="Goa planning",
            currency="INR",
            information="Beach villa stay, scooter rentals, and coastal dining split cleanly in integer paisa.",
            participants=[
                {"name": "Aditthan", "upi_id": "aditthan@okicici"},
                {"name": "Karthik", "upi_id": "karthik@okhdfcbank"},
                {"name": "Priya", "upi_id": "priya@okaxis"},
                {"name": "Rohan", "upi_id": ""},
            ],
        )
        by_name = {p["name"]: p["id"] for p in grp["participants"]}
        gid = grp["id"]

        self.add_expense(
            group_id=gid,
            title="Calangute Beach Villa (2 Nights)",
            expense_date="2026-12-12",
            amount_minor=1200000,
            category="Accommodation",
            paid_by_id=by_name["Aditthan"],
            split_mode=SplitMode.EVENLY,
            splits=[{"participant_id": pid, "weight": 1} for pid in by_name.values()],
            notes="Split equally across all 4 friends",
        )
        self.add_expense(
            group_id=gid,
            title="Scooter Rentals & Fuel",
            expense_date="2026-12-13",
            amount_minor=340000,
            category="Transport",
            paid_by_id=by_name["Karthik"],
            split_mode=SplitMode.BY_SHARES,
            splits=[
                {"participant_id": by_name["Aditthan"], "weight": 1},
                {"participant_id": by_name["Karthik"], "weight": 2},
                {"participant_id": by_name["Priya"], "weight": 1},
                {"participant_id": by_name["Rohan"], "weight": 1},
            ],
            notes="Karthik rode extra day",
        )
        self.add_expense(
            group_id=gid,
            title="Thalassa Sunset Dinner",
            expense_date="2026-12-13",
            amount_minor=485000,
            category="Food & Drinks",
            paid_by_id=by_name["Priya"],
            split_mode=SplitMode.BY_PERCENTAGE,
            splits=[
                {"participant_id": by_name["Aditthan"], "weight": 25},
                {"participant_id": by_name["Karthik"], "weight": 25},
                {"participant_id": by_name["Priya"], "weight": 30},
                {"participant_id": by_name["Rohan"], "weight": 20},
            ],
        )
        return grp
