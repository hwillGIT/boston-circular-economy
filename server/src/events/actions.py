"""Delivers events to whoever wants them, and keeps trying when that does not work.

An event is saved together with the change it tells about. That is what makes it reliable: if
the server stops one second later, the event is still there, and the next round picks it up.
"""

import logging
from collections import Counter
from collections.abc import Sequence

from events.listeners import Listener
from events.models import DeliveryReport, WaitingEvent
from events.rules import KEEP_DELIVERED_DAYS, wait_before_next_attempt
from events.storage import EventStorage, EventUnit

# Where problems are written down.
log = logging.getLogger("events")


def deliver_waiting_events(storage: EventStorage, listeners: Sequence[Listener]) -> DeliveryReport:
    """Delivers everything that is due, one event at a time.

    Each event has a transaction of its own. One that fails then cannot undo the others, and two
    of these can run side by side without delivering anything twice.
    """
    results: Counter[str] = Counter()
    while True:
        with storage.transaction() as unit:
            waiting = unit.events.take_next()
            if waiting is None:
                break
            results[_deliver(unit, waiting, listeners)] += 1
    with storage.transaction() as unit:
        unit.events.delete_delivered_older_than(KEEP_DELIVERED_DAYS)
    return DeliveryReport(
        delivered=results["delivered"], postponed=results["postponed"], given_up=results["given_up"]
    )


def try_given_up_events_again(storage: EventStorage) -> int:
    """Gives the events we had stopped trying a fresh start. Use it after fixing the cause."""
    with storage.transaction() as unit:
        return unit.events.try_given_up_again()


def _deliver(unit: EventUnit, waiting: WaitingEvent, listeners: Sequence[Listener]) -> str:
    """Offers one event to every listener that wants it and does not have it yet.

    A listener that fails does not stop the others. We only note what kind of error it was. The
    full message could hold an email address, and those may not be kept.
    """
    event = waiting.event
    has_it = set(waiting.delivered_to)
    problems = []
    for listener in listeners:
        if event.kind not in listener.kinds or listener.name in has_it:
            continue
        try:
            listener.receive(event)
            has_it.add(listener.name)
        except Exception as error:
            problems.append(f"{listener.name}: {type(error).__name__}")

    if not problems:
        unit.events.mark_delivered(event.id)
        return "delivered"

    problem = ", ".join(problems)
    wait = wait_before_next_attempt(waiting.attempts + 1)
    unit.events.postpone(event.id, frozenset(has_it), wait, problem)
    if wait is None:
        log.error("Gave up on event %s (%s): %s", event.id, event.kind, problem)
        return "given_up"
    log.warning("Event %s (%s) will be tried again in %s: %s", event.id, event.kind, wait, problem)
    return "postponed"
