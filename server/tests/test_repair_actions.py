"""Checks the repair actions with a pretend database, which makes these tests fast and easy
to run anywhere.

Copy this approach when you write the rules of a new action.
"""

from contextlib import nullcontext
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from events.models import EventKind
from events.storage import EventOutbox
from repairs.actions import UnknownClinic, UnknownRequest, change_repair_stage, submit_repair_request
from repairs.models import LockedRequest, RepairRequestInput, StageChangeInput
from repairs.stages import ChangedBy, Stage, StageChangeRefused
from repairs.storage import ClinicStore, RepairRequestStore

# A request for a coat with a broken zipper. The person is made up.
REQUEST = RepairRequestInput(
    clinic_id="roslindale", zipcode="02124", item="Coat", problem="Zipper", waiver_accepted=True,
    name="Eleanor Test", email="eleanor@example.com",
)


@pytest.fixture
def storage():
    """A pretend database. Each test tells it what to answer."""
    return SimpleNamespace(
        clinics=Mock(ClinicStore),
        repair_requests=Mock(RepairRequestStore),
        events=Mock(EventOutbox),
        transaction=nullcontext,
    )


def test_a_request_to_an_unknown_clinic_is_not_saved(storage):
    """Nobody would ever read it."""
    storage.clinics.exists.return_value = False
    with pytest.raises(UnknownClinic):
        submit_repair_request(storage, REQUEST)
    storage.repair_requests.add.assert_not_called()


@pytest.mark.parametrize("stage", [Stage.RESOLVED_FIXED, Stage.RESOLVED_UNFIXABLE])
def test_finishing_a_request_deletes_the_contact_details(storage, stage):
    """Whether it was repaired or not, nobody needs the phone number anymore."""
    storage.repair_requests.lock.return_value = LockedRequest(id=7, stage=Stage.IN_REPAIR)
    change_repair_stage(storage, "ABCD2345", StageChangeInput(stage=stage), ChangedBy.CLINIC)
    storage.repair_requests.delete_contact.assert_called_once_with(7)


def test_a_change_to_an_unknown_request_is_refused(storage):
    """A mistyped code changes nothing."""
    storage.repair_requests.lock.return_value = None
    with pytest.raises(UnknownRequest):
        change_repair_stage(storage, "x", StageChangeInput(stage=Stage.TRIAGED), ChangedBy.CLINIC)
    storage.repair_requests.save_stage.assert_not_called()


def test_a_change_tells_the_rest_of_the_site(storage):
    """Whoever wants to act on it only learns the facts, and nothing about the visitor."""
    storage.repair_requests.lock.return_value = LockedRequest(id=7, stage=Stage.SUBMITTED)
    change_repair_stage(storage, "ABCD2345", StageChangeInput(stage=Stage.TRIAGED), ChangedBy.CLINIC)
    (event,) = storage.events.add.call_args.args
    assert (event.kind, event.about) == (EventKind.REPAIR_STAGE_CHANGED, "7")
    assert event.details == {"from": "submitted", "to": "triaged", "changed_by": "clinic"}


def test_a_refused_change_tells_nobody(storage):
    """Nothing happened, so there is nothing to tell."""
    storage.repair_requests.lock.return_value = LockedRequest(id=7, stage=Stage.SUBMITTED)
    with pytest.raises(StageChangeRefused):
        change_repair_stage(
            storage, "ABCD2345", StageChangeInput(stage=Stage.RESOLVED_FIXED), ChangedBy.CLINIC
        )
    storage.events.add.assert_not_called()
