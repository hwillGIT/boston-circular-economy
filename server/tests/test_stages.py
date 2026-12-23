"""Checks the board on which repair requests move: every step that is allowed, and every
one that is not.
"""

from datetime import UTC, datetime, timedelta
from itertools import product

import pytest
from repairs.stages import ChangedBy, Stage, StageChangeRefused, check_change, is_finished

# A good time for an appointment.
TOMORROW = datetime.now(UTC) + timedelta(days=1)

# Every step a clinic may take. The list is written out in full, so nobody changes the order
# by accident: it has to be changed here too.
CLINIC_CHANGES = {
    ("submitted", "triaged"),
    ("submitted", "abandoned"),
    ("triaged", "scheduled"),
    ("triaged", "abandoned"),
    ("scheduled", "scheduled"),
    ("scheduled", "in_repair"),
    ("scheduled", "abandoned"),
    ("in_repair", "resolved_fixed"),
    ("in_repair", "resolved_unfixable"),
    ("in_repair", "abandoned"),
}
# Every step a visitor may take.
RESIDENT_CHANGES = {
    ("submitted", "abandoned"),
    ("triaged", "abandoned"),
    ("scheduled", "abandoned"),
}


@pytest.mark.parametrize("changed_by,allowed", [
    (ChangedBy.CLINIC, CLINIC_CHANGES),
    (ChangedBy.RESIDENT, RESIDENT_CHANGES),
])
@pytest.mark.parametrize("current,target", list(product(Stage, Stage)))
def test_every_pair_of_stages(current, target, changed_by, allowed):
    """Tries every step there is, for clinics and for visitors."""

    def change():
        """Takes one step."""
        check_change(current, target, changed_by, appointment_at=TOMORROW, note="A reason")

    if (current.value, target.value) in allowed:
        change()
    else:
        with pytest.raises(StageChangeRefused):
            change()


def test_finished_stages():
    """Exactly these three are the end of the road."""
    assert {stage.value for stage in Stage if is_finished(stage)} == {
        "resolved_fixed", "resolved_unfixable", "abandoned",
    }


@pytest.mark.parametrize("appointment_at", [None, datetime.now(UTC) - timedelta(minutes=1)])
def test_scheduling_needs_a_future_time(appointment_at):
    """No time at all, and one that is already over."""
    with pytest.raises(StageChangeRefused, match="in the future"):
        check_change(
            Stage.TRIAGED, Stage.SCHEDULED, ChangedBy.CLINIC, appointment_at=appointment_at
        )


def test_a_clinic_gives_a_reason_to_close_a_request():
    """The visitor is waiting, and deserves to know why."""
    with pytest.raises(StageChangeRefused, match="why"):
        check_change(Stage.SUBMITTED, Stage.ABANDONED, ChangedBy.CLINIC)
