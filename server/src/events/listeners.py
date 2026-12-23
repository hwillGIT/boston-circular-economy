"""Who gets to hear about events.

To react to something in a new way, such as sending an email, write one more class like
`ActivityLog` and add it to `LISTENERS`. Nothing else has to change.
"""

import logging
from typing import Protocol

from events.models import Event, EventKind


class Listener(Protocol):
    """Anyone who wants to know what happens on the site."""

    # A short name, used to remember who has an event already. Never change it.
    name: str
    # The kinds of events this listener wants.
    kinds: frozenset[EventKind]

    def receive(self, event: Event) -> None:
        """Acts on an event. Raise any error to get it again later.

        The same event can come twice, for example when the power fails right after an email went
        out. Use `event.id` to notice that where it matters.
        """


class ActivityLog:
    """Writes a line in the server's log for every event, so an operator can follow along."""

    name = "activity_log"
    kinds = frozenset(EventKind)

    def __init__(self) -> None:
        """Opens the log."""
        self._log = logging.getLogger("events")

    def receive(self, event: Event) -> None:
        """Writes the line."""
        facts = " ".join(f"{name}={value}" for name, value in sorted(event.details.items()))
        self._log.info("%s about=%s %s", event.kind, event.about, facts)


# Everyone who gets events on the real site.
LISTENERS: tuple[Listener, ...] = (ActivityLog(),)
