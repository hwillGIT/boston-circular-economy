"""A shopping list: everything the impact actions need from a database. `persistence/`
delivers it.
"""

from typing import Protocol

from impact.models import AreaCount, OutcomeInput


class VisitOutcomeStore(Protocol):
    """Where the answers to "Did it work out?" are kept."""

    def save(self, report: OutcomeInput) -> None:
        """Saves an answer. A second one about the same place in the same visit replaces
        the first.
        """

    def count_by_area(self) -> list[AreaCount]:
        """Counts what visitors reported and what clinics finished, in ZIP code order."""
        ...


class ImpactStorage(Protocol):
    """The part of the database that the impact actions may touch."""

    @property
    def visit_outcomes(self) -> VisitOutcomeStore:
        """The answers."""
