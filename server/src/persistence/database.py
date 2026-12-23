"""The one object the rest of the server uses to save and read data."""

from collections.abc import Iterator
from contextlib import AbstractContextManager, contextmanager
from pathlib import Path

from persistence.clinics import ClinicRepository
from persistence.connection import Connection, connect
from persistence.events import EventRepository
from persistence.personas import PersonaRepository
from persistence.places import PlaceRepository
from persistence.repair_requests import RepairRequestRepository
from persistence.visit_outcomes import VisitOutcomeRepository

# The file that describes every table.
SCHEMA = Path(__file__).with_name("schema.sql")


class Database:
    """A filing cabinet with one drawer for each kind of record.

    All drawers share one connection. Put several calls inside `with
    database.transaction():` and they are saved together. If one fails, none of them
    happened.
    """

    def __init__(self, connection: Connection) -> None:
        """Opens all the drawers."""
        self._connection = connection
        self.events = EventRepository(connection)
        self.personas = PersonaRepository(connection)
        self.places = PlaceRepository(connection)
        self.clinics = ClinicRepository(connection)
        self.repair_requests = RepairRequestRepository(connection)
        self.visit_outcomes = VisitOutcomeRepository(connection)

    def transaction(self) -> AbstractContextManager:
        """Saves everything done inside the `with` block, or none of it."""
        return self._connection.transaction()

    def create_tables(self) -> None:
        """Creates the tables that are missing. Everything that is already there stays as
        it is, so it is safe to run again.
        """
        self._connection.execute(SCHEMA.read_text())


@contextmanager
def open_database(url: str | None) -> Iterator[Database]:
    """Opens the cabinet for as long as the `with` block runs. Raises DatabaseUnavailable
    when there is no database to reach.
    """
    with connect(url) as connection:
        yield Database(connection)
