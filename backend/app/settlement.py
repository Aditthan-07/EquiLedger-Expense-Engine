"""Net balance calculation, min-cash-flow debt simplification, and settle sharing formatters."""

from dataclasses import dataclass
from typing import Dict, List
from urllib.parse import quote

from backend.app.money import format_minor_units, get_currency


@dataclass(frozen=True)
class SettlementTransfer:
    from_id: str
    to_id: str
    amount_minor: int


def compute_net_balances(
    participant_ids: List[str],
    expenses: List[dict],
) -> Dict[str, int]:
    """
    Compute exact net balance in minor units for each participant.
    Positive balance => participant is owed money (creditor).
    Negative balance => participant owes money (debtor).
    Invariant: sum(balances.values()) == 0.
    """
    balances: Dict[str, int] = {pid: 0 for pid in participant_ids}

    for exp in expenses:
        payer_id = exp["paid_by_id"]
        amount_minor = int(exp["amount_minor"])
        if payer_id in balances:
            balances[payer_id] += amount_minor

        for split in exp.get("splits", []):
            pid = split["participant_id"]
            if pid in balances:
                balances[pid] -= int(split["amount_minor"])

    return balances


def simplify_debts(balances: Dict[str, int]) -> List[SettlementTransfer]:
    """
    Compute minimum-transfer cash flow settlements using greedy creditor/debtor matching.
    Guarantees zero rounding drift and eliminates redundant intermediate transfers.
    """
    creditors = [[pid, amt] for pid, amt in balances.items() if amt > 0]
    debtors = [[pid, -amt] for pid, amt in balances.items() if amt < 0]

    # Sort descending by amount, tie-breaking by participant ID for deterministic output
    creditors.sort(key=lambda item: (-item[1], item[0]))
    debtors.sort(key=lambda item: (-item[1], item[0]))

    transfers: List[SettlementTransfer] = []
    c_idx = 0
    d_idx = 0

    while c_idx < len(creditors) and d_idx < len(debtors):
        cred_id, cred_amt = creditors[c_idx]
        debt_id, debt_amt = debtors[d_idx]

        settled = min(cred_amt, debt_amt)
        if settled > 0:
            transfers.append(
                SettlementTransfer(from_id=debt_id, to_id=cred_id, amount_minor=settled)
            )

        creditors[c_idx][1] -= settled
        debtors[d_idx][1] -= settled

        if creditors[c_idx][1] == 0:
            c_idx += 1
        if debtors[d_idx][1] == 0:
            d_idx += 1

    return transfers


def compute_pairwise_transfer_count(expenses: List[dict]) -> int:
    """Estimate unsimplified pairwise debtor->creditor edges across recorded expenses."""
    edges: Dict[tuple, int] = {}
    for exp in expenses:
        payer = exp["paid_by_id"]
        for split in exp.get("splits", []):
            debtor = split["participant_id"]
            amt = int(split["amount_minor"])
            if debtor != payer and amt > 0:
                pair = tuple(sorted((debtor, payer)))
                sign = 1 if debtor == pair[0] else -1
                edges[pair] = edges.get(pair, 0) + sign * amt
    return sum(1 for val in edges.values() if val != 0)


def build_upi_deep_link(
    upi_id: str,
    payee_name: str,
    amount_minor: int,
    currency_code: str = "INR",
    note: str = "EquiLedger Settlement",
) -> str:
    """Build a standard NPCI UPI intent link when payee has a UPI ID and currency is INR."""
    clean_upi = (upi_id or "").strip()
    if not clean_upi or currency_code.upper() != "INR" or amount_minor <= 0:
        return ""
    major_str = f"{amount_minor / 100:.2f}"
    return (
        f"upi://pay?pa={quote(clean_upi)}"
        f"&pn={quote(payee_name.strip())}"
        f"&am={major_str}&cu=INR&tn={quote(note.strip())}"
    )


def build_whatsapp_summary(
    group_name: str,
    currency_code: str,
    participants_by_id: Dict[str, str],
    transfers: List[SettlementTransfer],
    total_spend_minor: int,
) -> str:
    """Generate a clean, copy-ready WhatsApp group settlement summary."""
    get_currency(currency_code)
    total_str = format_minor_units(total_spend_minor, currency_code)
    lines = [
        f"💸 *{group_name} — EquiLedger Settlement*",
        f"Total Group Spend: {total_str}",
        "",
    ]
    if not transfers:
        lines.append("✅ All balances are settled! Zero transfers needed.")
    else:
        lines.append("*Suggested Transfers:*")
        for idx, t in enumerate(transfers, start=1):
            src = participants_by_id.get(t.from_id, t.from_id)
            dst = participants_by_id.get(t.to_id, t.to_id)
            amt = format_minor_units(t.amount_minor, currency_code)
            lines.append(f"{idx}. {src} → {dst}: *{amt}*")
    return "\n".join(lines)
