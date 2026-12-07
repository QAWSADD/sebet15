"""Strategy pattern for choosing a compatible substitution."""

from typing import Protocol


class ReplacementStrategy(Protocol):
    def choose(self, original, candidates):
        """Return one compatible in-stock candidate, or None."""


class ClosestPrice:
    """Choose by smallest absolute price difference, then by lower price and ID."""

    def choose(self, original, candidates):
        return min(
            candidates,
            key=lambda candidate: (
                abs(candidate["price_kzt"] - original["price_kzt"]),
                candidate["price_kzt"],
                candidate["id"],
            ),
            default=None,
        )
