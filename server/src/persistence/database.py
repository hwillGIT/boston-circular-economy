"""The one object the rest of the server uses to save and read data.

What is a transaction? Think of a bank transfer: money leaves one account and arrives in another.
Doing only half of it would be a disaster, so the bank does both or neither. This file works the same
way:

1. `Database` can look at everything, at any time.
2. `with database.transaction() as unit:` opens a transaction and gives you a `Unit`.
3. Only the `Unit` can save. Everything it saves counts when the block ends without an error. After an
   error, none of it happened.
4. When the block ends, the unit is used up. The next change needs a new one.

So nobody can save something and forget the transaction. Programmers call this a unit of work.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from persistence.clinics import ClinicReader, ClinicRepository
from persistence.connection import Connection, connect
from persistence.events import EventRepository
from persistence.personas import PersonaReader, PersonaRepository
from persistence.places import PlaceReader, PlaceRepository
from persistence.repair_requests import RepairRequestReader, RepairRequestRepository
from persistence.visit_outcomes import VisitOutcomeReader, VisitOutcomeRepository

# The file that describes every table.
SCHEMA = Path(__file__).with_name("schema.sql")


class Unit:
    """Everything that can be saved in one transaction. All drawers share one connection, which is
    what lets the database save them together.
    """

    def __init__(self, connection: Connection) -> None:
        """Opens all the drawers for saving."""
        self.events = EventRepository(connection)
        self.personas = PersonaRepository(connection)
        self.places = PlaceRepository(connection)
        self.clinics = ClinicRepository(connection)
        self.repair_requests = RepairRequestRepository(connection)
        self.visit_outcomes = VisitOutcomeRepository(connection)


class Database:
    """A filing cabinet with one drawer for each kind of record. You can look into every drawer. To
    put something in, open a transaction.
    """

    def __init__(self, connection: Connection) -> None:
        """Opens the drawers for looking. Events have no drawer here, because every use of them
        changes something.
        """
        self._connection = connection
        self.personas = PersonaReader(connection)
        self.places = PlaceReader(connection)
        self.clinics = ClinicReader(connection)
        self.repair_requests = RepairRequestReader(connection)
        self.visit_outcomes = VisitOutcomeReader(connection)

    @contextmanager
    def transaction(self) -> Iterator[Unit]:
        """Gives a unit that can save. Everything it saves inside the `with` block is saved
        together, or not at all.
        """
        unit = Unit(self._connection)
        try:
            with self._connection.transaction():
                yield unit
        finally:
            # The transaction is over, so take the drawers away. Saving with this unit from now on
            # fails, where it would otherwise save without a transaction.
            vars(unit).clear()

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
