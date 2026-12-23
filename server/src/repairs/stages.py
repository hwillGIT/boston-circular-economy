"""The stages of a repair request, and which one may follow which.

Think of a board game: a piece moves along the board, and from each square it can only reach
certain others. This file is the board. It is the only place that knows the order. To add a
stage, add it to `Stage` and to `NEXT_STAGES`.
"""

from datetime import UTC, datetime
from enum import StrEnum


class Stage(StrEnum):
    """Every stage a request can be in."""

    SUBMITTED = "submitted"  # sent by the resident
    TRIAGED = "triaged"  # read and accepted by the clinic
    SCHEDULED = "scheduled"  # has a clinic appointment
    IN_REPAIR = "in_repair"  # checked in at the clinic
    RESOLVED_FIXED = "resolved_fixed"
    RESOLVED_UNFIXABLE = "resolved_unfixable"
    ABANDONED = "abandoned"  # cancelled, declined, or missed


class ChangedBy(StrEnum):
    """Who moved a request. The visitor may do less than the clinic."""

    RESIDENT = "resident"
    CLINIC = "clinic"


# The board itself: from each stage, the stages it can go to. An empty line is the end of
# the road.
NEXT_STAGES: dict[Stage, tuple[Stage, ...]] = {
    Stage.SUBMITTED: (Stage.TRIAGED, Stage.ABANDONED),
    Stage.TRIAGED: (Stage.SCHEDULED, Stage.ABANDONED),
    # A scheduled request can be scheduled again, for a new time.
    Stage.SCHEDULED: (Stage.IN_REPAIR, Stage.SCHEDULED, Stage.ABANDONED),
    Stage.IN_REPAIR: (Stage.RESOLVED_FIXED, Stage.RESOLVED_UNFIXABLE, Stage.ABANDONED),
    Stage.RESOLVED_FIXED: (),
    Stage.RESOLVED_UNFIXABLE: (),
    Stage.ABANDONED: (),
}

# In these stages a visitor can still take the request back. After that the clinic has the
# item in its hands, and only the clinic can change something.
CANCELLABLE = frozenset({Stage.SUBMITTED, Stage.TRIAGED, Stage.SCHEDULED})


class StageChangeRefused(Exception):
    """This request cannot make this change. Each reason below is a kind of its own, so the website
    can give each one its own words.
    """

    # Facts to fill in, such as the stage the request is in now.
    details: dict[str, str] | None = None


class RequestFinished(StageChangeRefused):
    """The request has reached the end."""

    def __init__(self) -> None:
        """Says it in a sentence."""
        super().__init__("This request is finished and cannot change.")


class ClinicHasItem(StageChangeRefused):
    """A visitor wants to change something after handing in the item."""

    def __init__(self) -> None:
        """Says it in a sentence."""
        super().__init__("The clinic has your item. Call the clinic to change this request.")


class StepNotAllowed(StageChangeRefused):
    """The board has no arrow between these two stages. Often someone else moved the request
    first.
    """

    def __init__(self, current: Stage, target: Stage) -> None:
        """Says where the request is now, and where it cannot go."""
        self.details = {"current": _words(current), "target": _words(target)}
        super().__init__(
            f"This request is now {_words(current)}, so it cannot move to {_words(target)}."
            " Reload the page to see the latest."
        )


class AppointmentNotInFuture(StageChangeRefused):
    """The appointment has no time, or a time that has passed."""

    def __init__(self) -> None:
        """Says it in a sentence."""
        super().__init__("Choose an appointment time in the future.")


class ClosingReasonMissing(StageChangeRefused):
    """The clinic closes a request and does not say why."""

    def __init__(self) -> None:
        """Says it in a sentence."""
        super().__init__("Tell the visitor why the clinic is closing this request.")


def is_finished(stage: Stage) -> bool:
    """Says whether a request has reached the end. Nothing can follow."""
    return not NEXT_STAGES[stage]


def check_change(
    current: Stage,
    target: Stage,
    changed_by: ChangedBy,
    *,
    appointment_at: datetime | None = None,
    note: str | None = None,
) -> None:
    """Lets a change pass, or raises the kind of StageChangeRefused that fits.

    - A finished request stays as it is.
    - A visitor can only cancel, and only before the clinic has the item.
    - A stage can only be followed by one of its next stages.
    - An appointment has to be in the future.
    - A clinic that closes a request has to say why.
    """
    if is_finished(current):
        raise RequestFinished
    if changed_by is ChangedBy.RESIDENT and not (
        target is Stage.ABANDONED and current in CANCELLABLE
    ):
        raise ClinicHasItem
    if target not in NEXT_STAGES[current]:
        raise StepNotAllowed(current, target)
    if target is Stage.SCHEDULED and (
        appointment_at is None or appointment_at <= datetime.now(UTC)
    ):
        raise AppointmentNotInFuture
    if target is Stage.ABANDONED and changed_by is ChangedBy.CLINIC and not note:
        raise ClosingReasonMissing


def _words(stage: Stage) -> str:
    """Writes a stage the way people say it: "in repair" instead of "in_repair"."""
    return stage.value.replace("_", " ")
