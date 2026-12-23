"""Reads places straight from the files of the data jobs, for anyone who works without a
database.
"""

from pathlib import Path

from contracts.domain import Location
from data_store import LocalDataStore


class PlaceFiles:
    """A list of places that comes from a folder."""

    def __init__(self, folder: Path) -> None:
        """Remembers which folder to look in."""
        self._folder = folder

    def list_all(self) -> list[Location]:
        """Gives every place in the files. Before the data jobs have run there are none,
        and the list is empty.
        """
        try:
            return LocalDataStore(self._folder).read_output_locations()
        except FileNotFoundError:
            return []
