"""A shopping list: everything the persona actions need from a database. `persistence/`
delivers it.
"""

from typing import Protocol

from personas.models import PersonaVisitInput, UsageCounts


class PersonaStore(Protocol):
    """Where personas and visits are kept."""

    def save_visit(self, visit: PersonaVisitInput) -> None:
        """Saves a visit as it stands so far. Saving the same one again changes nothing."""

    def count_usage(self) -> UsageCounts:
        """Counts everything, without deciding what may be shown."""


class PersonaStorage(Protocol):
    """The part of the database that the persona actions may touch."""

    @property
    def personas(self) -> PersonaStore:
        """The personas and their visits."""
