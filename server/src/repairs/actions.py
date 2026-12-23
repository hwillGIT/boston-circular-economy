"""Everything visitors and clinics can do with a repair request: send it, follow it, move
it along, or take it back.

Each function tells the whole story of one action, step by step. The rules about stages are
in `stages.py`, and saving happens in `persistence/`.

Every change also leaves an event. The functions here never wait for whoever acts on it, so a
slow email service cannot keep a visitor waiting.
"""

import hashlib
import secrets

from events.models import Event, EventKind

from repairs.models import (
    Clinic,
    ClinicRepairRequest,
    RepairRequestInput,
    RepairRequestStatus,
    StageChangeInput,
)
from repairs.stages import ChangedBy, Stage, check_change, is_finished
from repairs.storage import RepairStorage

# What a tracking code is made of. 0 and O look alike, and so do 1, I, and L, so none of
# them is used.
CODE_LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
# Eight characters. That is short enough to read over the phone, and far too many
# combinations to guess.
CODE_LENGTH = 8

# A request that never gets finished keeps its name and phone number for this many days.
# After that we delete them, since nobody needs them anymore.
CONTACT_DAYS = 180


class UnknownClinic(Exception):
    """This place does not take requests through our site."""

    def __init__(self) -> None:
        """Says it in a sentence."""
        super().__init__("This place does not receive repair requests here.")


class UnknownRequest(Exception):
    """We have no request with this code. A clinic also gets this answer for the requests
    of another clinic.
    """

    def __init__(self) -> None:
        """Says it in a sentence."""
        super().__init__("We do not have a request with this code.")


def register_clinic(storage: RepairStorage, location_id: str, name: str) -> str:
    """Lets a place receive requests, and gives its key.

    The key is shown this one time and never saved. We only keep a fingerprint of it, so a
    stolen database opens nothing. A new key replaces the old one.
    """
    key = secrets.token_urlsafe(24)
    with storage.transaction() as unit:
        unit.clinics.save(Clinic(location_id=location_id, name=name), _hash(key))
    return key


def list_clinics(storage: RepairStorage) -> list[Clinic]:
    """Gives every place that takes requests."""
    return storage.clinics.list_all()


def find_clinic_by_key(storage: RepairStorage, key: str) -> Clinic | None:
    """Finds the clinic a key belongs to, or nothing when no clinic has it."""
    return storage.clinics.find_by_key_hash(_hash(key))


def submit_repair_request(storage: RepairStorage, request: RepairRequestInput) -> RepairRequestStatus:
    """Sends a request to a clinic, and gives back its status with the tracking code.

    A request that arrives twice, because the visitor lost the connection and tried again,
    is saved once. Old contact details are cleaned up along the way, so no separate job is
    needed for it.
    """
    code = "".join(secrets.choice(CODE_LETTERS) for _ in range(CODE_LENGTH))
    with storage.transaction() as unit:
        if not unit.clinics.exists(request.clinic_id):
            raise UnknownClinic
        request_id = unit.repair_requests.add(request, code, Stage.SUBMITTED)
        if request_id is None:
            code = unit.repair_requests.tracking_code_of(request.submission_id)
        else:
            unit.repair_requests.add_change(request_id, Stage.SUBMITTED, ChangedBy.RESIDENT, None)
            unit.events.add(
                Event(EventKind.REPAIR_REQUESTED, str(request_id), {"clinic_id": request.clinic_id})
            )
        unit.repair_requests.delete_contacts_older_than(CONTACT_DAYS)
    return get_repair_status(storage, code)


def change_repair_stage(
    storage: RepairStorage,
    tracking_code: str,
    change: StageChangeInput,
    changed_by: ChangedBy,
    *,
    clinic_id: str | None = None,
) -> None:
    """Moves a request to another stage. When the rules say no, StageChangeRefused is
    raised and nothing changes.

    A clinic brings its `clinic_id`. The request of another clinic is then unknown to it, as
    if it did not exist.
    """
    with storage.transaction() as unit:
        # The lock makes a second change wait, so it is checked against the stage the first one saved.
        request = unit.repair_requests.lock(_tidy(tracking_code), clinic_id)
        if request is None:
            raise UnknownRequest
        check_change(
            request.stage,
            change.stage,
            changed_by,
            appointment_at=change.appointment_at,
            note=change.note,
        )
        unit.repair_requests.save_stage(request.id, _only_what_applies(change))
        unit.repair_requests.add_change(request.id, change.stage, changed_by, change.note)
        unit.events.add(
            Event(
                EventKind.REPAIR_STAGE_CHANGED,
                str(request.id),
                {"from": request.stage, "to": change.stage, "changed_by": changed_by},
            )
        )
        if is_finished(change.stage):
            unit.repair_requests.delete_contact(request.id)


def cancel_repair_request(storage: RepairStorage, tracking_code: str) -> RepairRequestStatus:
    """Takes a request back for the visitor who sent it."""
    abandoned = StageChangeInput(stage=Stage.ABANDONED)
    change_repair_stage(storage, tracking_code, abandoned, ChangedBy.RESIDENT)
    return get_repair_status(storage, tracking_code)


def get_repair_status(storage: RepairStorage, tracking_code: str) -> RepairRequestStatus:
    """Gives what someone with a tracking code may see. Contact details are left out."""
    found = storage.repair_requests.find(_tidy(tracking_code))
    if found is None:
        raise UnknownRequest
    return RepairRequestStatus(**found.model_dump(include=set(RepairRequestStatus.model_fields)))


def list_clinic_requests(storage: RepairStorage, clinic_id: str) -> list[ClinicRepairRequest]:
    """Gives everything a clinic was sent."""
    return storage.repair_requests.list_for_clinic(clinic_id)


def _hash(key: str) -> str:
    """Makes a fingerprint of a key. Our keys are long and random, so a simple fingerprint
    is safe enough.
    """
    # Keys are long and random, so a plain hash is enough.
    return hashlib.sha256(key.encode()).hexdigest()


def _tidy(tracking_code: str) -> str:
    """Accepts a code the way people type it: in small letters, with spaces, or with a dash."""
    return tracking_code.upper().replace("-", "").replace(" ", "")


def _only_what_applies(change: StageChangeInput) -> StageChangeInput:
    """Drops what does not belong to this change. An appointment only makes sense when a
    visit is planned, and a weight only when the item was repaired.
    """
    return change.model_copy(
        update={
            "appointment_at": change.appointment_at if change.stage is Stage.SCHEDULED else None,
            "weight_lb": change.weight_lb if change.stage is Stage.RESOLVED_FIXED else None,
        }
    )
