"""The one object the rest of the server uses to save and read data."""

from collections.abc import Iterator
from contextlib import AbstractContextManager, contextmanager
from pathlib import Path

from persistence.clinics import ClinicRepository
from persistence.connection import Connection, connect
from persistence.personas import PersonaRepository
from persistence.places import PlaceRepository
from persistence.repair_requests import RepairRequestRepository
from persistence.visit_outcomes import VisitOutcomeRepository

SCHEMA = Path(__file__).with_name("schema.sql")


class Database:
    """Holds one repository for each kind of record. They share a connection.

    Wrap several calls in `with database.transaction():` to save all of them or none.
    """

    def __init__(self, connection: Connection) -> None:
        self._connection = connection
        self.personas = PersonaRepository(connection)
        self.places = PlaceRepository(connection)
        self.clinics = ClinicRepository(connection)
        self.repair_requests = RepairRequestRepository(connection)
        self.visit_outcomes = VisitOutcomeRepository(connection)

    def transaction(self) -> AbstractContextManager:
        return self._connection.transaction()

    def create_tables(self) -> None:
        """Creates the tables that are missing. Existing data stays as it is."""
        self._connection.execute(SCHEMA.read_text())


@contextmanager
def open_database(url: str | None) -> Iterator[Database]:
    """Raises DatabaseUnavailable when there is no database to reach."""
    with connect(url) as connection:
        yield Database(connection)
