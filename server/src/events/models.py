"""What an event is: a note that something happened on the site.

Think of the bell on a shop counter. Whoever rings it does not need to know who will come. The
repair code says "a request arrived", and anyone who cares about that can act on it later.
"""

from dataclasses import dataclass, field
from datetime import UTC, datetime
from enum import StrEnum
from uuid import UUID, uuid4


class EventKind(StrEnum):
    """What can happen. Names are in the past tense, because it already did."""

    REPAIR_REQUESTED = "repair_requested"  # a visitor sent a request to a clinic
    REPAIR_STAGE_CHANGED = "repair_stage_changed"  # a request moved to another stage


@dataclass(frozen=True)
class Event:
    """One thing that happened. It is never changed afterwards.

    It holds no names, email addresses, phone numbers, or tracking codes. An event is kept for
    a while, and those have to disappear when a repair ends.
    """

    # What happened.
    kind: EventKind
    # The number of the thing it happened to, such as a repair request.
    about: str
    # A few plain facts, such as the new stage.
    details: dict[str, str]
    # A random number. A listener that gets the same event twice recognizes it by this.
    id: UUID = field(default_factory=uuid4)
    # When it happened.
    happened_at: datetime = field(default_factory=lambda: datetime.now(UTC))


@dataclass(frozen=True)
class WaitingEvent:
    """An event that has not reached every listener yet."""

    # The event itself.
    event: Event
    # How many times we tried to deliver it before.
    attempts: int
    # The listeners that already have it. They do not get it again.
    delivered_to: frozenset[str]


@dataclass(frozen=True)
class DeliveryReport:
    """What came of one round of deliveries."""

    # Events that every listener has now.
    delivered: int
    # Events that we will try again later.
    postponed: int
    # Events that failed too often. A person has to look at these.
    given_up: int
