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


def test_upi_link_and_whatsapp_summary_formatting():
    link = build_upi_deep_link("aditthan@okicici", "Aditthan", 12550, "INR", "Goa Trip")
    assert link.startswith("upi://pay?pa=aditthan%40okicici")
    assert "am=125.50" in link
    assert "cu=INR" in link

    # Non-INR or empty UPI returns blank
    assert build_upi_deep_link("x@upi", "X", 500, "USD") == ""
    assert build_upi_deep_link("", "X", 500, "INR") == ""

    summary = build_whatsapp_summary(
        group_name="Goa planning",
        currency_code="INR",
        participants_by_id={"a": "Aditthan", "b": "Karthik"},
        transfers=simplify_debts({"a": 5000, "b": -5000}),
        total_spend_minor=10000,
    )
    assert "Goa planning" in summary
    assert "Karthik → Aditthan" in summary
    assert "₹50.00" in summary


def test_group_stats_excludes_reimbursements_from_spend():
    participants = [{"id": "a", "name": "A"}, {"id": "b", "name": "B"}]
    expenses = [
        {
            "paid_by_id": "a",
            "amount_minor": 2000,
            "category": "Food & Drinks",
            "expense_date": "2026-12-13",
            "is_reimbursement": False,
            "splits": [
                {"participant_id": "a", "amount_minor": 1000},
                {"participant_id": "b", "amount_minor": 1000},
            ],
        },
        {
            "paid_by_id": "b",
            "amount_minor": 1000,
            "category": "Reimbursement",
            "expense_date": "2026-12-14",
            "is_reimbursement": True,
            "splits": [{"participant_id": "a", "amount_minor": 1000}],
        },
    ]
    stats = compute_group_stats(participants, expenses)
    assert stats["total_spend_minor"] == 2000
    assert stats["total_reimbursements_minor"] == 1000
    assert stats["expense_count"] == 1
    assert stats["reimbursement_count"] == 1
    assert stats["by_category"] == [{"category": "Food & Drinks", "amount_minor": 2000, "pct": 100.0}]
