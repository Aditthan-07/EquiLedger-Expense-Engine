"""Tests for net balance derivation, debt simplification, UPI links, and analytics."""

from backend.app.analytics import compute_group_stats
from backend.app.settlement import (
    build_upi_deep_link,
    build_whatsapp_summary,
    compute_net_balances,
    compute_pairwise_transfer_count,
    simplify_debts,
)


def test_debt_simplification_eliminates_chains_and_preserves_zero_sum():
    # A owes B 500, B owes C 500 -> single transfer A -> C 500
    expenses = [
        {
            "paid_by_id": "B",
            "amount_minor": 500,
            "splits": [{"participant_id": "A", "amount_minor": 500}],
        },
        {
            "paid_by_id": "C",
            "amount_minor": 500,
            "splits": [{"participant_id": "B", "amount_minor": 500}],
        },
    ]
    net = compute_net_balances(["A", "B", "C"], expenses)
    assert net == {"A": -500, "B": 0, "C": 500}
    assert sum(net.values()) == 0

    assert compute_pairwise_transfer_count(expenses) == 2
    transfers = simplify_debts(net)
    assert len(transfers) == 1
    assert transfers[0].from_id == "A"
    assert transfers[0].to_id == "C"
    assert transfers[0].amount_minor == 500

