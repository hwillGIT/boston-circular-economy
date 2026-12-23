"""Saves events in the database, and hands them out for delivery."""

from datetime import timedelta
from uuid import UUID

from events.models import Event, EventKind, WaitingEvent
from psycopg.types.json import Jsonb

from persistence.connection import Connection


class EventRepository:
    """The drawer with events. The rest of the site calls it the tray for outgoing mail. Only a
    transaction gives you one, since every use of it changes something.
    """

    def __init__(self, connection: Connection) -> None:
        """Shares the connection with the other drawers. That is what lets an event be saved
        together with the change it tells about.
        """
        self._connection = connection

    def add(self, event: Event) -> None:
        """Puts an event in the tray."""
        self._connection.execute(
            "INSERT INTO events (id, kind, about, details, happened_at) VALUES (%s, %s, %s, %s, %s)",
            (event.id, event.kind.value, event.about, Jsonb(event.details), event.happened_at),
        )

    def take_next(self) -> WaitingEvent | None:
        """Takes the oldest event that is due. `SKIP LOCKED` steps over the ones that someone
        else is delivering right now. A kind that this version of the site does not know stays in
        the tray, so it cannot block the others.
        """
        row = self._connection.execute(
            """
            SELECT id, kind, about, details, happened_at, attempts, delivered_to FROM events
            WHERE next_attempt_at <= clock_timestamp() AND kind = ANY(%s)
            ORDER BY happened_at, id LIMIT 1
            FOR UPDATE SKIP LOCKED
            """,
            ([kind.value for kind in EventKind],),
        ).fetchone()
        if row is None:
            return None
        event = Event(
            kind=EventKind(row["kind"]),
            about=row["about"],
            details=row["details"],
            id=row["id"],
            happened_at=row["happened_at"],
        )
        return WaitingEvent(event, row["attempts"], frozenset(row["delivered_to"]))

    def mark_delivered(self, event_id: UUID) -> None:
        """Notes that every listener has the event."""
        self._connection.execute(
            """
            UPDATE events
            SET delivered_at = now(), next_attempt_at = NULL, attempts = attempts + 1, last_problem = NULL
            WHERE id = %s
            """,
            (event_id,),
        )

    def postpone(
        self, event_id: UUID, delivered_to: frozenset[str], wait: timedelta | None, problem: str
    ) -> None:
        """Notes a failed try. Without a wait there is no next one."""
        self._connection.execute(
            """
            UPDATE events
            SET attempts = attempts + 1, delivered_to = %s, last_problem = %s,
                next_attempt_at = clock_timestamp() + %s::interval
            WHERE id = %s
            """,
            (sorted(delivered_to), problem, wait, event_id),
        )

    def try_given_up_again(self) -> int:
        """Puts the events we had given up on back in the tray, and says how many."""
        return self._connection.execute(
            """
            UPDATE events SET attempts = 0, next_attempt_at = now()
            WHERE next_attempt_at IS NULL AND delivered_at IS NULL
            """
        ).rowcount

    def delete_delivered_older_than(self, days: int) -> None:
        """Clears out old events that everyone has."""
        self._connection.execute(
            "DELETE FROM events WHERE delivered_at < now() - make_interval(days => %s)", (days,)
        )
