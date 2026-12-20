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

    for bad in ("NaN", "Infinity", "not-a-number"):
        with pytest.raises(ValueError):
            to_minor_units(bad, "INR")


def test_even_split_remainder_preserves_exact_sum():
    # ₹100.00 (10000 paisa) / 3 people = 3334 + 3333 + 3333
    splits = compute_splits(10000, SplitMode.EVENLY, [("a", 1), ("b", 1), ("c", 1)])
    assert sum(splits.values()) == 10000
    assert splits == {"a": 3334, "b": 3333, "c": 3333}


def test_shares_and_percentage_splits_use_largest_remainder():
    shares = compute_splits(1000, SplitMode.BY_SHARES, [("a", 1), ("b", 2), ("c", 3)])
    assert sum(shares.values()) == 1000
    assert shares["c"] > shares["b"] > shares["a"]

    pct = compute_splits(1001, SplitMode.BY_PERCENTAGE, [("a", 33.33), ("b", 33.33), ("c", 33.34)])
    assert sum(pct.values()) == 1001


def test_exact_amount_split_and_validation_guards():
    exact = compute_splits(5000, SplitMode.BY_AMOUNT, [("a", 3200), ("b", 1800)])
    assert exact == {"a": 3200, "b": 1800}

    with pytest.raises(ValueError, match="sum to 100%"):
        compute_splits(1000, SplitMode.BY_PERCENTAGE, [("a", 50), ("b", 40)])

    with pytest.raises(ValueError, match="equal expense total"):
        compute_splits(1000, SplitMode.BY_AMOUNT, [("a", 500), ("b", 400)])

    with pytest.raises(ValueError, match="Duplicate"):
        compute_splits(1000, SplitMode.EVENLY, [("a", 1), ("a", 1)])

    with pytest.raises(ValueError, match="greater than zero"):
        compute_splits(0, SplitMode.EVENLY, [("a", 1)])
