"""The stages of a repair request and the changes allowed between them.

This file is the only definition of that order. To add a stage, add it to `Stage` and `NEXT_STAGES`.
"""

from datetime import UTC, datetime
from enum import StrEnum


class Stage(StrEnum):
    SUBMITTED = "submitted"  # sent by the resident
    TRIAGED = "triaged"  # read and accepted by the clinic
    SCHEDULED = "scheduled"  # has a clinic appointment
    IN_REPAIR = "in_repair"  # checked in at the clinic
    RESOLVED_FIXED = "resolved_fixed"
    RESOLVED_UNFIXABLE = "resolved_unfixable"
    ABANDONED = "abandoned"  # cancelled, declined, or missed


class ChangedBy(StrEnum):
    RESIDENT = "resident"
    CLINIC = "clinic"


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

# A resident can cancel until the clinic has the item. The clinic makes every other change.
CANCELLABLE = frozenset({Stage.SUBMITTED, Stage.TRIAGED, Stage.SCHEDULED})


class StageChangeRefused(Exception):
    """The request cannot make this change. The message says why, in words a visitor can read."""


def is_finished(stage: Stage) -> bool:
    return not NEXT_STAGES[stage]


def check_change(
    current: Stage,
    target: Stage,
    changed_by: ChangedBy,
    *,
    appointment_at: datetime | None = None,
    note: str | None = None,
) -> None:
    """Raises StageChangeRefused unless the request may go from `current` to `target`."""
    if is_finished(current):
        raise StageChangeRefused("This request is finished and cannot change.")
    if changed_by is ChangedBy.RESIDENT and not (
        target is Stage.ABANDONED and current in CANCELLABLE
    ):
        raise StageChangeRefused("The clinic has your item. Call the clinic to change this request.")
    if target not in NEXT_STAGES[current]:
        raise StageChangeRefused(
            f"This request is now {_words(current)}, so it cannot move to {_words(target)}."
            " Reload the page to see the latest."
        )
    if target is Stage.SCHEDULED and (
        appointment_at is None or appointment_at <= datetime.now(UTC)
    ):
        raise StageChangeRefused("Choose an appointment time in the future.")
    if target is Stage.ABANDONED and changed_by is ChangedBy.CLINIC and not note:
        raise StageChangeRefused("Tell the visitor why the clinic is closing this request.")


def _words(stage: Stage) -> str:
    return stage.value.replace("_", " ")
