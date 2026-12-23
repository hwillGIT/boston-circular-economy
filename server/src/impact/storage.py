"""What the impact actions need saved. persistence/ provides it."""

from typing import Protocol

from impact.models import AreaCount, OutcomeInput


class VisitOutcomeStore(Protocol):
    def save(self, report: OutcomeInput) -> None:
        """Saves an answer. A second answer about the same place in the same visit replaces the first."""

    def count_by_area(self) -> list[AreaCount]:
        """Counts what visitors reported and what clinics finished, in ZIP code order."""
        ...


class ImpactStorage(Protocol):
    @property
    def visit_outcomes(self) -> VisitOutcomeStore: ...
