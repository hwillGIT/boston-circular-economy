"""What the place actions need saved or read. persistence/ provides it."""

from collections.abc import Iterable
from contextlib import AbstractContextManager
from typing import Protocol

from contracts.domain import DataSource, Location


class PlaceList(Protocol):
    """Anywhere the site can read its places from: the database, or the ETL files when there is none."""

    def list_all(self) -> list[Location]: ...


class PlaceStore(PlaceList, Protocol):
    def lock(self) -> None:
        """Makes a second load wait until this transaction ends."""

    def listed_ids(self) -> set[str]: ...
    def ids_by_source(self, source: DataSource) -> dict[str, str]: ...
    def replace_list(
        self, locations: Iterable[Location], source: DataSource, source_ids: dict[str, str]
    ) -> None: ...


class PlaceStorage(Protocol):
    @property
    def places(self) -> PlaceStore: ...

    def transaction(self) -> AbstractContextManager:
        """Saves everything done inside the `with` block, or none of it."""
        ...
