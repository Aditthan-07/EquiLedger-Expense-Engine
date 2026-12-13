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

