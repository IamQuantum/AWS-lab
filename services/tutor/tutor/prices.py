"""What Claude costs, so the service can cap spend. Dollars per million tokens."""

from typing import Any, NamedTuple


class Price(NamedTuple):
    input: float
    output: float


# From the Claude API reference, cached 2026-11-03. Update when prices or the model list change.
PRICES: dict[str, Price] = {
    "claude-sonnet-5-5": Price(2.00, 10.00),
    "claude-opus-5-5": Price(4.00, 20.00),
    "claude-haiku-5-5": Price(0.10, 0.50),
}
CACHE_WRITE = 1.25  # x input price
CACHE_READ = 0.10  # x input price
_HIGHEST = Price(max(p.input for p in PRICES.values()), max(p.output for p in PRICES.values()))


def cost(model: str, usage: Any) -> float:
    """Dollars for one response's usage. A model missing from the table pays the highest price, so caps still hold."""
    p = PRICES.get(model, _HIGHEST)
    n = lambda field: getattr(usage, field, None) or 0  # noqa: E731
    per_m = (
        n("input_tokens") * p.input
        + n("output_tokens") * p.output
        + n("cache_creation_input_tokens") * p.input * CACHE_WRITE
        + n("cache_read_input_tokens") * p.input * CACHE_READ
    )
    return per_m / 1_000_000
