"""What residents and clinics can do with a repair request."""

import hashlib
import secrets

from repairs.models import (
    Clinic,
    ClinicRepairRequest,
    RepairRequestInput,
    RepairRequestStatus,
    StageChangeInput,
)
from repairs.stages import ChangedBy, Stage, check_change, is_finished
from repairs.storage import RepairStorage

# Letters and digits that are hard to mistake for one another: no 0, O, 1, I, or L.
CODE_LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
CODE_LENGTH = 8

# Contact details of a request that never finished are deleted after this many days.
CONTACT_DAYS = 180


class UnknownClinic(Exception):
    pass


class UnknownRequest(Exception):
    pass


def register_clinic(storage: RepairStorage, location_id: str, name: str) -> str:
    """Lets a place receive requests. Returns its new key, which is not saved and replaces any old one."""
    key = secrets.token_urlsafe(24)
    storage.clinics.save(Clinic(location_id=location_id, name=name), _hash(key))
    return key


def list_clinics(storage: RepairStorage) -> list[Clinic]:
    return storage.clinics.list_all()


def find_clinic_by_key(storage: RepairStorage, key: str) -> Clinic | None:
    return storage.clinics.find_by_key_hash(_hash(key))


def submit_repair_request(storage: RepairStorage, request: RepairRequestInput) -> RepairRequestStatus:
    """Sends a request to a clinic. A submission that was already saved is not saved again."""
    code = "".join(secrets.choice(CODE_LETTERS) for _ in range(CODE_LENGTH))
    with storage.transaction():
        if not storage.clinics.exists(request.clinic_id):
            raise UnknownClinic
        request_id = storage.repair_requests.add(request, code, Stage.SUBMITTED)
        if request_id is None:
            code = storage.repair_requests.tracking_code_of(request.submission_id)
        else:
            storage.repair_requests.add_change(request_id, Stage.SUBMITTED, ChangedBy.RESIDENT, None)
        storage.repair_requests.delete_contacts_older_than(CONTACT_DAYS)
    return get_repair_status(storage, code)


def change_repair_stage(
    storage: RepairStorage,
    tracking_code: str,
    change: StageChangeInput,
    changed_by: ChangedBy,
    *,
    clinic_id: str | None = None,
) -> None:
    """Moves a request to another stage, or raises StageChangeRefused and changes nothing.

    A clinic passes its `clinic_id`, and another clinic's request is then unknown to it.
    """
    with storage.transaction():
        # The lock makes a second change wait, so it is checked against the stage the first one saved.
        request = storage.repair_requests.lock(_tidy(tracking_code), clinic_id)
        if request is None:
            raise UnknownRequest
        check_change(
            request.stage,
            change.stage,
            changed_by,
            appointment_at=change.appointment_at,
            note=change.note,
        )
        storage.repair_requests.save_stage(request.id, _only_what_applies(change))
        storage.repair_requests.add_change(request.id, change.stage, changed_by, change.note)
        if is_finished(change.stage):
            storage.repair_requests.delete_contact(request.id)


def cancel_repair_request(storage: RepairStorage, tracking_code: str) -> RepairRequestStatus:
    """Cancels a request for the resident who sent it."""
    abandoned = StageChangeInput(stage=Stage.ABANDONED)
    change_repair_stage(storage, tracking_code, abandoned, ChangedBy.RESIDENT)
    return get_repair_status(storage, tracking_code)


def get_repair_status(storage: RepairStorage, tracking_code: str) -> RepairRequestStatus:
    """Gives what the holder of a tracking code may see, without any contact details."""
    found = storage.repair_requests.find(_tidy(tracking_code))
    if found is None:
        raise UnknownRequest
    return RepairRequestStatus(**found.model_dump(include=set(RepairRequestStatus.model_fields)))


def list_clinic_requests(storage: RepairStorage, clinic_id: str) -> list[ClinicRepairRequest]:
    return storage.repair_requests.list_for_clinic(clinic_id)


def _hash(key: str) -> str:
    # Keys are long and random, so a plain hash is enough.
    return hashlib.sha256(key.encode()).hexdigest()


def _tidy(tracking_code: str) -> str:
    """Accepts a code as people type it: lower case, with spaces or a hyphen."""
    return tracking_code.upper().replace("-", "").replace(" ", "")


def _only_what_applies(change: StageChangeInput) -> StageChangeInput:
    """Drops an appointment from any change but scheduling, and a weight from any but a repair."""
    return change.model_copy(
        update={
            "appointment_at": change.appointment_at if change.stage is Stage.SCHEDULED else None,
            "weight_lb": change.weight_lb if change.stage is Stage.RESOLVED_FIXED else None,
        }
    )
