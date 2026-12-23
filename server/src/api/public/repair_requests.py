from api.dependencies import NO_DATABASE, CurrentDatabase
from api.refusals import explains_refusals
from fastapi import APIRouter, status
from repairs import actions
from repairs.models import Clinic, RepairRequestInput, RepairRequestStatus

router = APIRouter()

UNKNOWN_CODE = {status.HTTP_404_NOT_FOUND: {"description": "No request has this tracking code."}}


@router.get("/clinics", responses=NO_DATABASE)
def list_clinics(database: CurrentDatabase) -> list[Clinic]:
    """Lists the places that receive repair requests through this site."""
    return actions.list_clinics(database)


@router.post(
    "/repair-requests",
    status_code=status.HTTP_201_CREATED,
    responses={
        **NO_DATABASE,
        status.HTTP_404_NOT_FOUND: {"description": "The place does not receive requests here."},
    },
)
@explains_refusals()
def submit_repair_request(request: RepairRequestInput, database: CurrentDatabase) -> RepairRequestStatus:
    """Sends a request to a clinic. Sending the same `submission_id` again returns the first request."""
    return actions.submit_repair_request(database, request)


@router.get("/repair-requests/{tracking_code}", responses={**NO_DATABASE, **UNKNOWN_CODE})
@explains_refusals()
def get_repair_request(tracking_code: str, database: CurrentDatabase) -> RepairRequestStatus:
    return actions.get_repair_status(database, tracking_code)


@router.post("/repair-requests/{tracking_code}/cancel", responses={**NO_DATABASE, **UNKNOWN_CODE})
@explains_refusals()
def cancel_repair_request(tracking_code: str, database: CurrentDatabase) -> RepairRequestStatus:
    """Cancels a request for the resident. Answers 422 once the clinic has the item."""
    return actions.cancel_repair_request(database, tracking_code)
