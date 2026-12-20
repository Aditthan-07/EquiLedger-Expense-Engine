"""Integer-minor-unit monetary arithmetic and deterministic split allocation."""

from dataclasses import dataclass
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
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
    try:
        dec = amount if isinstance(amount, Decimal) else Decimal(str(amount))
    except InvalidOperation as exc:
        raise ValueError(f"Invalid monetary amount: {amount!r}") from exc
    if not dec.is_finite():
        raise ValueError(f"Monetary amount must be finite, got {amount!r}")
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

    if split_mode == SplitMode.BY_SHARES:
        weights = [w for _, w in items]
        if any(w < 0 for w in weights):
            raise ValueError("Split shares cannot be negative")
        total_weight = sum(weights)
        if total_weight <= 0:
            raise ValueError("Total split shares must be greater than zero")
        # Largest-remainder method (Hamilton method) for fair fractional share rounding
        exact = [(Decimal(total_minor) * Decimal(str(w))) / Decimal(str(total_weight)) for w in weights]
        floors = [int(x) for x in exact]
        fracs = [(x - f, idx) for idx, (x, f) in enumerate(zip(exact, floors))]
        fracs.sort(key=lambda pair: (-pair[0], pair[1]))
        leftover = total_minor - sum(floors)
        for i in range(leftover):
            floors[fracs[i][1]] += 1
        return dict(zip(pids, floors))

    if split_mode == SplitMode.BY_PERCENTAGE:
        pcts = [Decimal(str(w)) for _, w in items]
        if any(p < 0 for p in pcts):
            raise ValueError("Split percentages cannot be negative")
        pct_sum = sum(pcts)
        if abs(pct_sum - Decimal("100")) > Decimal("0.01"):
            raise ValueError(f"Split percentages must sum to 100%, got {pct_sum}%")
        exact = [(Decimal(total_minor) * p) / Decimal("100") for p in pcts]
        floors = [int(x) for x in exact]
        fracs = [(x - f, idx) for idx, (x, f) in enumerate(zip(exact, floors))]
        fracs.sort(key=lambda pair: (-pair[0], pair[1]))
        leftover = total_minor - sum(floors)
        for i in range(leftover):
            floors[fracs[i][1]] += 1
        return dict(zip(pids, floors))

    if split_mode == SplitMode.BY_AMOUNT:
        raw_minor = [int(round(w)) for _, w in items]
        if any(a < 0 for a in raw_minor):
            raise ValueError("Exact split amounts cannot be negative")
        if sum(raw_minor) != total_minor:
            raise ValueError(
                f"Exact split amounts sum ({sum(raw_minor)}) must equal expense total ({total_minor})"
            )
        return dict(zip(pids, raw_minor))

    raise ValueError(f"Unsupported split mode: {split_mode}")
