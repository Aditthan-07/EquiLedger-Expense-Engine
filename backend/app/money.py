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

