"""A shopping list: everything the event code needs from a database. `persistence/` delivers it."""

from contextlib import AbstractContextManager
from datetime import timedelta
from typing import Protocol
from uuid import UUID

from events.models import Event, WaitingEvent


class EventOutbox(Protocol):
    """The tray for outgoing mail. Other parts of the site put their events here."""

    def add(self, event: Event) -> None:
        """Puts an event in the tray.

        Call this inside `with storage.transaction():`, next to the change it tells about. Then
        both are saved, or neither is.
        """


class EventQueue(EventOutbox, Protocol):
    """The same tray, seen by the one who delivers the mail."""

    def take_next(self) -> WaitingEvent | None:
        """Takes the oldest event that is due, and keeps others away from it until the
        transaction ends. Gives nothing when the tray is empty.
        """
        ...

    def mark_delivered(self, event_id: UUID) -> None:
        """Notes that every listener has the event."""

    def postpone(
        self, event_id: UUID, delivered_to: frozenset[str], wait: timedelta | None, problem: str
    ) -> None:
        """Notes a failed try, who has the event already, and when to try again. Without a wait
        we stop trying.
        """

    def try_given_up_again(self) -> int:
        """Puts the events we had given up on back in the tray, and says how many."""
        ...

    def delete_delivered_older_than(self, days: int) -> None:
        """Clears out old events that everyone has."""


class EventStorage(Protocol):
    """The part of the database that delivering events may touch."""

    @property
    def events(self) -> EventQueue:
        """The tray."""

    def transaction(self) -> AbstractContextManager:
        """Saves everything done inside the `with` block, or none of it."""
        ...
