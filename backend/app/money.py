"""Integer-minor-unit monetary arithmetic and deterministic split allocation."""

from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
from enum import Enum
from typing import Dict, Iterable, List, Tuple


@dataclass(frozen=True)
class CurrencySpec:
    code: str
    name: str
    symbol: str
    minor_units: int


CURRENCIES: Dict[str, CurrencySpec] = {
    "INR": CurrencySpec(code="INR", name="Indian Rupee (INR)", symbol="₹", minor_units=2),
    "USD": CurrencySpec(code="USD", name="US Dollar (USD)", symbol="$", minor_units=2),
    "EUR": CurrencySpec(code="EUR", name="Euro (EUR)", symbol="€", minor_units=2),
    "GBP": CurrencySpec(code="GBP", name="British Pound (GBP)", symbol="£", minor_units=2),
    "JPY": CurrencySpec(code="JPY", name="Japanese Yen (JPY)", symbol="¥", minor_units=0),
}


class SplitMode(str, Enum):
    EVENLY = "EVENLY"
    BY_SHARES = "BY_SHARES"
    BY_PERCENTAGE = "BY_PERCENTAGE"
    BY_AMOUNT = "BY_AMOUNT"


def get_currency(code: str) -> CurrencySpec:
    normalized = str(code or "INR").strip().upper()
    if normalized not in CURRENCIES:
        raise ValueError(f"Unsupported currency '{code}'. Supported: {', '.join(CURRENCIES)}")
    return CURRENCIES[normalized]


def to_minor_units(amount: float | int | str | Decimal, currency_code: str = "INR") -> int:
    """Convert a major-unit monetary value into signed 64-bit integer minor units."""
    spec = get_currency(currency_code)
    dec = Decimal(str(amount))
    scale = Decimal(10) ** spec.minor_units
    return int((dec * scale).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def format_minor_units(minor: int, currency_code: str = "INR") -> str:
    """Format integer minor units as a clean human-readable currency string."""
    spec = get_currency(currency_code)
    sign = "-" if minor < 0 else ""
    abs_val = abs(int(minor))
    if spec.minor_units == 0:
        return f"{sign}{spec.symbol}{abs_val:,}"
    divisor = 10 ** spec.minor_units
    major = abs_val // divisor
    rem = abs_val % divisor
    return f"{sign}{spec.symbol}{major:,}.{rem:0{spec.minor_units}d}"


def _distribute_remainder(base_shares: List[int], target_total: int, participant_ids: List[str]) -> Dict[str, int]:
    """Allocate +/-1 minor unit deterministically so sum(shares) == target_total."""
    remainder = target_total - sum(base_shares)
    result = list(base_shares)
    if remainder != 0 and len(result) > 0:
        step = 1 if remainder > 0 else -1
        for i in range(abs(remainder)):
            result[i % len(result)] += step
    return dict(zip(participant_ids, result))


def compute_splits(
    total_minor: int,
    split_mode: SplitMode,
    allocations: Iterable[Tuple[str, float]],
) -> Dict[str, int]:
    """
    Compute exact integer minor-unit split amounts across participants.

    Every returned split preserves sum(splits.values()) == total_minor.
    """
    if total_minor <= 0:
        raise ValueError("Expense amount must be strictly greater than zero")

    items = [(str(pid), float(weight)) for pid, weight in allocations]
    if not items:
        raise ValueError("At least one participant must be included in split allocations")

    pids = [pid for pid, _ in items]
    if len(set(pids)) != len(pids):
        raise ValueError("Duplicate participant IDs in split allocations")

    if split_mode == SplitMode.EVENLY:
        count = len(pids)
        base = total_minor // count
        return _distribute_remainder([base] * count, total_minor, pids)

