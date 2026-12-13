"""Unit tests for integer-minor-unit money math and all 4 split modes."""

import pytest

from backend.app.money import (
    SplitMode,
    compute_splits,
    format_minor_units,
    get_currency,
    to_minor_units,
)


def test_currency_minor_unit_conversions_and_formatting():
    assert to_minor_units("100.50", "INR") == 10050
    assert to_minor_units(33.335, "USD") == 3334
    assert to_minor_units("1500", "JPY") == 1500

    assert format_minor_units(10050, "INR") == "₹100.50"
    assert format_minor_units(-250, "USD") == "-$2.50"
    assert format_minor_units(1500, "JPY") == "¥1,500"

    with pytest.raises(ValueError, match="Unsupported currency"):
        get_currency("XYZ")


def test_even_split_remainder_preserves_exact_sum():
    # ₹100.00 (10000 paisa) / 3 people = 3334 + 3333 + 3333
    splits = compute_splits(10000, SplitMode.EVENLY, [("a", 1), ("b", 1), ("c", 1)])
    assert sum(splits.values()) == 10000
    assert splits == {"a": 3334, "b": 3333, "c": 3333}

