"""Checks that an event is never lost, never made up, and never tells who the visitor is."""

from datetime import timedelta

import pytest
from events.actions import deliver_waiting_events, try_given_up_events_again
from events.listeners import LISTENERS, ActivityLog
from events.models import DeliveryReport, Event, EventKind
from events.rules import MAXIMUM_ATTEMPTS, wait_before_next_attempt
from persistence.database import open_database
from persistence.events import EventRepository
from persistence.repair_requests import RepairRequestRepository
from repairs.actions import change_repair_stage, submit_repair_request
from repairs.models import RepairRequestInput, StageChangeInput
from repairs.stages import ChangedBy, Stage


class Listener:
    """A listener that remembers what it got, and fails when it is told to."""

    kinds = frozenset(EventKind)

    def __init__(self, name, error=None):
        """Starts with nothing heard."""
        self.name, self.error, self.heard = name, error, []

    def receive(self, event):
        """Remembers the event, or fails."""
        if self.error:
            raise self.error
        self.heard.append(event.id)


def request(**changes):
    """Fills in the repair form. The person is made up."""
    return RepairRequestInput(**{
        "clinic_id": "roslindale", "zipcode": "02124", "item": "Coat", "problem": "Zipper",
        "waiver_accepted": True, "name": "Eleanor Test", "email": "eleanor@example.com",
        "phone": "617-555-0100", **changes,
    })


def rows(connection):
    """Looks straight into the tray."""
    return connection.execute("SELECT * FROM events ORDER BY happened_at").fetchall()


def skip_the_wait(connection):
    """Pretends that the waiting time is over."""
    connection.execute("UPDATE events SET next_attempt_at = now() WHERE next_attempt_at IS NOT NULL")


def test_a_request_and_its_event_are_saved_together(database, connection, clinic):
    """The clinic's answer leaves an event as well."""
    sent = submit_repair_request(database, request())
    change_repair_stage(database, sent.tracking_code, StageChangeInput(stage=Stage.TRIAGED), ChangedBy.CLINIC)
    assert [row["kind"] for row in rows(connection)] == ["repair_requested", "repair_stage_changed"]


@pytest.mark.parametrize(
    ("drawer", "step"),
    [(EventRepository, "add"), (RepairRequestRepository, "delete_contacts_older_than")],
)
def test_a_crash_while_saving_leaves_neither(database, connection, clinic, monkeypatch, drawer, step):
    """The server stops halfway, either while saving the event or right after it."""
    def crash(*_):
        """Pulls the plug."""
        raise KeyboardInterrupt

    monkeypatch.setattr(drawer, step, crash)
    with pytest.raises(KeyboardInterrupt):
        submit_repair_request(database, request())
    assert rows(connection) == []
    assert connection.execute("SELECT count(*) AS n FROM repair_requests").fetchone()["n"] == 0


def test_a_request_that_is_sent_twice_happened_once(database, connection, clinic):
    """The visitor lost the connection and tried again."""
    form = request()
    submit_repair_request(database, form)
    submit_repair_request(database, form)
    assert len(rows(connection)) == 1


def test_an_event_never_tells_who_the_visitor_is(database, connection, clinic):
    """Events are kept longer than contact details, so none of those may be in here."""
    sent = submit_repair_request(database, request())
    change_repair_stage(
        database, sent.tracking_code, StageChangeInput(stage=Stage.ABANDONED, note="Call Eleanor"),
        ChangedBy.CLINIC,
    )
    everything = str(rows(connection))
    for secret in ("Eleanor", "example.com", "555", sent.tracking_code):
        assert secret not in everything


def test_every_listener_hears_an_event_once(database, connection, clinic):
    """A second round has nothing left to do."""
    submit_repair_request(database, request())
    first, second = Listener("first"), Listener("second")
    assert deliver_waiting_events(database, [first, second]) == DeliveryReport(1, 0, 0)
    assert deliver_waiting_events(database, [first, second]) == DeliveryReport(0, 0, 0)
    assert len(first.heard) == len(second.heard) == 1


def test_a_failed_delivery_is_tried_again_for_that_listener_only(database, connection, clinic):
    """The email service is down. The others still hear the news, and hear it once."""
    submit_repair_request(database, request())
    fine, broken = Listener("fine"), Listener("broken", ConnectionError("eleanor@example.com refused"))
    assert deliver_waiting_events(database, [broken, fine]) == DeliveryReport(0, 1, 0)
    (row,) = rows(connection)
    assert row["delivered_to"] == ["fine"]
    assert row["last_problem"] == "broken: ConnectionError"  # and not the address in the message

    # Its turn has not come yet.
    assert deliver_waiting_events(database, [broken, fine]) == DeliveryReport(0, 0, 0)

    broken.error = None
    skip_the_wait(connection)
    assert deliver_waiting_events(database, [broken, fine]) == DeliveryReport(1, 0, 0)
    assert len(broken.heard) == len(fine.heard) == 1


def test_we_stop_trying_and_can_start_again(database, connection, clinic):
    """Nobody has to dig in the database after a long outage."""
    submit_repair_request(database, request())
    listener = Listener("broken", ConnectionError())
    for _ in range(MAXIMUM_ATTEMPTS - 1):
        assert deliver_waiting_events(database, [listener]).postponed == 1
        skip_the_wait(connection)
    assert deliver_waiting_events(database, [listener]) == DeliveryReport(0, 0, 1)
    skip_the_wait(connection)
    assert deliver_waiting_events(database, [listener]) == DeliveryReport(0, 0, 0)

    listener.error = None
    assert try_given_up_events_again(database) == 1
    assert deliver_waiting_events(database, [listener]) == DeliveryReport(1, 0, 0)


def test_one_broken_event_does_not_hold_up_the_others(database, connection, clinic):
    """An event of a kind we do not know stays where it is."""
    connection.execute(
        "INSERT INTO events (id, kind, about, details, happened_at)"
        " VALUES (gen_random_uuid(), 'from_the_future', '1', '{}', now() - interval '1 day')"
    )
    submit_repair_request(database, request())
    assert deliver_waiting_events(database, [Listener("one")]) == DeliveryReport(1, 0, 0)


def test_a_crash_during_delivery_loses_nothing(database, connection, clinic):
    """The power fails while an event is on its way."""
    submit_repair_request(database, request())
    with pytest.raises(KeyboardInterrupt):
        deliver_waiting_events(database, [Listener("one", KeyboardInterrupt())])
    assert deliver_waiting_events(database, [Listener("one")]) == DeliveryReport(1, 0, 0)


def test_two_deliveries_side_by_side_do_not_share_an_event(database, database_url, clinic):
    """The second one steps over what the first one has in its hands."""
    submit_repair_request(database, request())
    with open_database(database_url) as other, database.transaction() as unit:
        assert unit.events.take_next() is not None
        assert deliver_waiting_events(other, [Listener("one")]) == DeliveryReport(0, 0, 0)


def test_old_events_are_cleared_out(database, connection, clinic):
    """Only the ones that everybody has. One that is still waiting stays."""
    for _ in range(2):
        submit_repair_request(database, request())
    deliver_waiting_events(database, [Listener("one")])
    submit_repair_request(database, request())
    connection.execute("UPDATE events SET delivered_at = delivered_at - interval '15 days'")
    deliver_waiting_events(database, [Listener("one", ConnectionError())])
    (left,) = rows(connection)
    assert left["delivered_at"] is None


def test_the_wait_doubles_and_then_stops():
    """Patience, and an end to it."""
    waits = [wait_before_next_attempt(failed) for failed in range(1, MAXIMUM_ATTEMPTS + 1)]
    assert waits == [*(timedelta(minutes=minutes) for minutes in (1, 2, 4, 8, 16)), None]


def test_the_activity_log_writes_a_readable_line(caplog):
    """Someone should be able to follow along without opening the database."""
    caplog.set_level("INFO", logger="events")
    ActivityLog().receive(Event(EventKind.REPAIR_STAGE_CHANGED, "7", {"from": "submitted", "to": "triaged"}))
    assert caplog.messages == ["repair_stage_changed about=7 from=submitted to=triaged"]


def test_listeners_have_different_names():
    """The name says who has an event. Two with the same name would take each other's mail."""
    names = [listener.name for listener in LISTENERS]
    assert len(names) == len(set(names))
