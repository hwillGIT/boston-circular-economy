"""A shopping list: everything the impact actions need from a database. `persistence/`
delivers it.
"""

from contextlib import AbstractContextManager
from typing import Protocol

from impact.models import AreaCount, OutcomeInput


class VisitOutcomeCounts(Protocol):
    """The answers to "Did it work out?", for counting."""

    def count_by_area(self) -> list[AreaCount]:
        """Counts what visitors reported and what clinics finished, in ZIP code order."""
        ...


class VisitOutcomeStore(VisitOutcomeCounts, Protocol):
    """The answers to "Did it work out?", for counting and saving."""

    def save(self, report: OutcomeInput) -> None:
        """Saves an answer. A second one about the same place in the same visit replaces
        the first.
        """


class ImpactUnit(Protocol):
    """Everything an impact action can save. It is saved together, or not at all."""

    @property
    def visit_outcomes(self) -> VisitOutcomeStore:
        """The answers."""


class ImpactStorage(Protocol):
    """The part of the database that the impact actions may touch."""

    @property
    def visit_outcomes(self) -> VisitOutcomeCounts:
        """The answers, for counting."""

    def transaction(self) -> AbstractContextManager[ImpactUnit]:
        """Opens a transaction. Everything saved with the unit it gives is saved together, or not
        at all.
        """
        ...
