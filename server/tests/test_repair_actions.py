"""Tests the repair actions with a stand-in for the storage. No database is needed.

Copy this approach to test the rules of a new action.
"""

from contextlib import nullcontext
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from repairs.actions import UnknownClinic, UnknownRequest, change_repair_stage, submit_repair_request
from repairs.models import LockedRequest, RepairRequestInput, StageChangeInput
from repairs.stages import ChangedBy, Stage
from repairs.storage import ClinicStore, RepairRequestStore

REQUEST = RepairRequestInput(
    clinic_id="roslindale", zipcode="02124", item="Coat", problem="Zipper", waiver_accepted=True,
    name="Eleanor Test", email="eleanor@example.com",
)


@pytest.fixture
def storage():
    return SimpleNamespace(
        clinics=Mock(ClinicStore), repair_requests=Mock(RepairRequestStore), transaction=nullcontext
    )


def test_a_request_to_an_unknown_clinic_is_not_saved(storage):
    storage.clinics.exists.return_value = False
    with pytest.raises(UnknownClinic):
        submit_repair_request(storage, REQUEST)
    storage.repair_requests.add.assert_not_called()


@pytest.mark.parametrize("stage", [Stage.RESOLVED_FIXED, Stage.RESOLVED_UNFIXABLE])
def test_finishing_a_request_deletes_the_contact_details(storage, stage):
    storage.repair_requests.lock.return_value = LockedRequest(id=7, stage=Stage.IN_REPAIR)
    change_repair_stage(storage, "ABCD2345", StageChangeInput(stage=stage), ChangedBy.CLINIC)
    storage.repair_requests.delete_contact.assert_called_once_with(7)


def test_a_change_to_an_unknown_request_is_refused(storage):
    storage.repair_requests.lock.return_value = None
    with pytest.raises(UnknownRequest):
        change_repair_stage(storage, "x", StageChangeInput(stage=Stage.TRIAGED), ChangedBy.CLINIC)
    storage.repair_requests.save_stage.assert_not_called()
