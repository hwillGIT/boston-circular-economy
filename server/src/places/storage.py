"""A shopping list: everything the place actions need from a database. `persistence/`
delivers it.

The actions only know this list. That is why tests can run them with a pretend database, and
why the real one could be replaced without touching a rule.
"""

from collections.abc import Iterable
from contextlib import AbstractContextManager
from typing import Protocol

from contracts.domain import DataSource, Location


class PlaceList(Protocol):
    """Anything the site can read its places from. That is the database, or the files of
    the data jobs when there is no database.
    """

    def list_all(self) -> list[Location]:
        """Gives every listed place."""


class PlaceStore(PlaceList, Protocol):
    """A list of places that can also be replaced. Only a transaction gives you one."""

    def lock(self) -> None:
        """Makes a second load wait until this one is done, so two of them never mix."""

    def listed_ids(self) -> set[str]:
        """Gives the numbers of the places on the site now."""

    def ids_by_source(self, source: DataSource) -> dict[str, str]:
        """Says which of our places belongs to each record of a source."""

    def replace_list(
        self, locations: Iterable[Location], source: DataSource, source_ids: dict[str, str]
    ) -> None:
        """Lists exactly these places from now on."""


class PlaceUnit(Protocol):
    """Everything a place action can save. It is saved together, or not at all."""

    @property
    def places(self) -> PlaceStore:
        """The places."""


class PlaceStorage(Protocol):
    """The part of the database that the place actions may touch."""

    def transaction(self) -> AbstractContextManager[PlaceUnit]:
        """Opens a transaction. Everything saved with the unit it gives is saved together, or not
        at all.
        """
        ...
