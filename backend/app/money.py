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

