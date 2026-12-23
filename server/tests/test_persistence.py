"""Checks the database setup itself."""

import pytest
from events.models import Event, EventKind
from repairs.models import Clinic
from repairs.stages import ChangedBy, Stage

def test_creating_the_tables_again_keeps_the_data(database, clinic):
    """Someone will run the setup twice one day. Nothing may get lost."""
    before = database.clinics.list_all()
    database.create_tables()
    assert before and database.clinics.list_all() == before


# What someone would write who has never heard of transactions.
CLINIC = Clinic(location_id="dorchester", name="Dorchester Fix-It Clinic")


def test_saving_without_a_transaction_is_impossible(database, connection):
    """Someone forgets the `with` line. The code stops at once, and nothing is saved."""
    for forgotten in [
        lambda: database.clinics.save(CLINIC, "key"),
        lambda: database.repair_requests.add_change(1, Stage.TRIAGED, ChangedBy.CLINIC, None),
        lambda: database.events.add(Event(EventKind.REPAIR_REQUESTED, "1", {})),
    ]:
        with pytest.raises(AttributeError):
            forgotten()
    assert not connection.execute("SELECT FROM clinics WHERE location_id = 'dorchester'").fetchall()


def test_a_failure_halfway_saves_nothing(database):
    """The clinic was already saved when something broke. It is taken back."""
    with pytest.raises(ZeroDivisionError), database.transaction() as unit:
        unit.clinics.save(CLINIC, "key")
        assert unit.clinics.exists("dorchester")
        1 / 0
    assert not database.clinics.exists("dorchester")


def test_a_unit_is_used_up_when_its_transaction_ends(database):
    """The name `unit` still exists after the block. Saving with it would skip the transaction."""
    with database.transaction() as unit:
        unit.clinics.save(CLINIC, "key")
    assert database.clinics.exists("dorchester")
    with pytest.raises(AttributeError):
        unit.clinics.save(CLINIC, "another key")
