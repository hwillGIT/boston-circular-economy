"""A shopping list: everything the persona actions need from a database. `persistence/`
delivers it.
"""

from contextlib import AbstractContextManager
from typing import Protocol

from personas.models import PersonaVisitInput, UsageCounts


class PersonaCounts(Protocol):
    """The personas and visits, for counting."""

    def count_usage(self) -> UsageCounts:
        """Counts everything, without deciding what may be shown."""


class PersonaStore(PersonaCounts, Protocol):
    """The personas and visits, for counting and saving."""

    def save_visit(self, visit: PersonaVisitInput) -> None:
        """Saves a visit as it stands so far. Saving the same one again changes nothing."""


class PersonaUnit(Protocol):
    """Everything a persona action can save. It is saved together, or not at all."""

    @property
    def personas(self) -> PersonaStore:
        """The personas and their visits."""


class PersonaStorage(Protocol):
    """The part of the database that the persona actions may touch."""

    @property
    def personas(self) -> PersonaCounts:
        """The personas and their visits, for counting."""

    def transaction(self) -> AbstractContextManager[PersonaUnit]:
        """Opens a transaction. Everything saved with the unit it gives is saved together, or not
        at all.
        """
        ...
