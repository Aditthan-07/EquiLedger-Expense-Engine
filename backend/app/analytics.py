"""Group spending analytics: totals, per-participant breakdowns, categories, and timelines."""

from collections import defaultdict
from typing import Dict, List


def compute_group_stats(
    participants: List[dict],
    expenses: List[dict],
) -> dict:
    """Compute spending summaries excluding internal reimbursements from group spend."""
    total_spend_minor = 0
    total_reimbursements_minor = 0

    paid_map: Dict[str, int] = {p["id"]: 0 for p in participants}
    paid_count_map: Dict[str, int] = {p["id"]: 0 for p in participants}
    share_map: Dict[str, int] = {p["id"]: 0 for p in participants}
    category_map: Dict[str, int] = defaultdict(int)
    daily_map: Dict[str, int] = defaultdict(int)

    for exp in expenses:
        amt = int(exp["amount_minor"])
        is_reimb = bool(exp.get("is_reimbursement"))

        if is_reimb:
            total_reimbursements_minor += amt
            continue

        total_spend_minor += amt
        payer_id = exp["paid_by_id"]
        if payer_id in paid_map:
            paid_map[payer_id] += amt
            paid_count_map[payer_id] += 1

        for split in exp.get("splits", []):
            pid = split["participant_id"]
            if pid in share_map:
                share_map[pid] += int(split["amount_minor"])

        cat = exp.get("category") or "General"
        category_map[cat] += amt

        day = str(exp.get("expense_date") or "")[:10]
        if day:
            daily_map[day] += amt

    by_participant = []
    for p in participants:
        pid = p["id"]
        paid_minor = paid_map[pid]
        share_minor = share_map[pid]
        paid_pct = round((paid_minor / total_spend_minor) * 100.0, 1) if total_spend_minor > 0 else 0.0
        by_participant.append(
            {
                "participant_id": pid,
                "name": p["name"],
                "paid_minor": paid_minor,
                "share_minor": share_minor,
                "expense_count": paid_count_map[pid],
                "paid_pct": paid_pct,
            }
        )

    by_category = [
        {
            "category": cat,
            "amount_minor": amt,
            "pct": round((amt / total_spend_minor) * 100.0, 1) if total_spend_minor > 0 else 0.0,
        }
        for cat, amt in sorted(category_map.items(), key=lambda x: (-x[1], x[0]))
    ]

    over_time = [
        {"date": day, "amount_minor": amt}
        for day, amt in sorted(daily_map.items())
    ]

    return {
        "total_spend_minor": total_spend_minor,
        "total_reimbursements_minor": total_reimbursements_minor,
        "expense_count": sum(1 for e in expenses if not e.get("is_reimbursement")),
        "reimbursement_count": sum(1 for e in expenses if e.get("is_reimbursement")),
        "by_participant": by_participant,
        "by_category": by_category,
        "over_time": over_time,
    }
