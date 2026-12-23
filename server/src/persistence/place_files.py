from pathlib import Path

from contracts.domain import Location
from data_store import LocalDataStore


class PlaceFiles:
    """Reads places straight from the ETL files, for work without a database."""

    def __init__(self, folder: Path) -> None:
        self._folder = folder

    def list_all(self) -> list[Location]:
        """The list is empty until the ETL has run."""
        try:
            return LocalDataStore(self._folder).read_output_locations()
        except FileNotFoundError:
            return []
