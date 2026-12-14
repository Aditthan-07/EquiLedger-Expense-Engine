"""Command-line interface for EquiLedger ledger management and settlement reporting."""

import argparse
import json
from pathlib import Path
from typing import List

from backend.app.analytics import compute_group_stats
from backend.app.db import DEFAULT_DB_PATH, EquiLedgerStore
from backend.app.money import format_minor_units
from backend.app.settlement import compute_net_balances, simplify_debts


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="equiledger", description="EquiLedger Expense & Settlement CLI")
    parser.add_argument("--db", type=Path, default=DEFAULT_DB_PATH, help="Path to SQLite ledger database")

    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("list-groups", help="List all expense groups")

    bal_parser = sub.add_parser("balances", help="Show net balances and minimum-transfer plan for a group")
    bal_parser.add_argument("group_id", help="Target group ID")

    stats_parser = sub.add_parser("stats", help="Output JSON spending statistics for a group")
    stats_parser.add_argument("group_id", help="Target group ID")

    csv_parser = sub.add_parser("export-csv", help="Print CSV export rows for a group")
    csv_parser.add_argument("group_id", help="Target group ID")
    return parser


def main(argv: List[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    store = EquiLedgerStore(args.db)

    if args.command == "list-groups":
        groups = store.list_groups()
        if not groups:
            print("No groups found.")
            return 0
        for g in groups:
            print(f"{g['id']} | {g['name']} ({g['currency']}) | members={g['participant_count']} | expenses={g['expense_count']}")
        return 0

    grp = store.get_group(args.group_id)
    if not grp:
        print(f"Group '{args.group_id}' not found.")
        return 1

    expenses = store.list_expenses(args.group_id)

    if args.command == "balances":
        by_id = {p["id"]: p["name"] for p in grp["participants"]}
        net = compute_net_balances(list(by_id.keys()), expenses)
        transfers = simplify_debts(net)
        print(f"Balances for {grp['name']} ({grp['currency']}):")
        for pid, name in by_id.items():
            print(f"  {name}: {format_minor_units(net[pid], grp['currency'])}")
        print("Suggested transfers:")
        if not transfers:
            print("  All settled.")
        for t in transfers:
            print(f"  {by_id[t.from_id]} -> {by_id[t.to_id]}: {format_minor_units(t.amount_minor, grp['currency'])}")
        return 0

    if args.command == "stats":
        print(json.dumps(compute_group_stats(grp["participants"], expenses), indent=2))
        return 0

    if args.command == "export-csv":
        print("Date,Title,Category,Paid By,Amount,Split Mode")
        for exp in expenses:
            amt = format_minor_units(exp["amount_minor"], grp["currency"])
            print(f"{exp['expense_date']},{exp['title']},{exp['category']},{exp['paid_by_name']},{amt},{exp['split_mode']}")
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
