"""The routes for a visitor who wants something repaired: which clinics take requests,
sending one, following it, and taking it back.

There are no accounts. The tracking code works like the ticket from a dry cleaner: whoever
holds it can ask how things are going.
"""

from api.answers import ErrorResponse
from api.dependencies import NO_DATABASE, CurrentDatabase
from api.refusals import explains_refusals
from fastapi import APIRouter, status
from repairs import actions
from repairs.models import Clinic, RepairRequestInput, RepairRequestStatus

# Collects the routes in this file. `main.py` adds them to the server.
router = APIRouter()

# Tells readers of the documentation that a route can answer 404.
UNKNOWN_CODE = {
    status.HTTP_404_NOT_FOUND: {
        "model": ErrorResponse,
        "description": "No request has this tracking code.",
    }
}


@router.get("/clinics", responses=NO_DATABASE)
def list_clinics(database: CurrentDatabase) -> list[Clinic]:
    """Lists the places that take repair requests through this site."""
    return actions.list_clinics(database)


@router.post(
    "/repair-requests",
    status_code=status.HTTP_201_CREATED,
    responses={
        **NO_DATABASE,
        status.HTTP_404_NOT_FOUND: {
            "model": ErrorResponse,
            "description": "The place does not receive requests here.",
        },
    },
)
@explains_refusals()
def submit_repair_request(request: RepairRequestInput, database: CurrentDatabase) -> RepairRequestStatus:
    """Sends a request to a clinic.

    When the connection drops, send it again with the same `submission_id`. The answer is
    then the first request, and nothing is saved twice.
    """
    return actions.submit_repair_request(database, request)


@router.get("/repair-requests/{tracking_code}", responses={**NO_DATABASE, **UNKNOWN_CODE})
@explains_refusals()
def get_repair_request(tracking_code: str, database: CurrentDatabase) -> RepairRequestStatus:
    """Shows where a request is now, and everything that happened to it. It never shows a
    name, an email address, or a phone number, because a tracking code can end up in the
    wrong hands.
    """
    return actions.get_repair_status(database, tracking_code)


@router.post("/repair-requests/{tracking_code}/cancel", responses={**NO_DATABASE, **UNKNOWN_CODE})
@explains_refusals()
def cancel_repair_request(tracking_code: str, database: CurrentDatabase) -> RepairRequestStatus:
    """Takes a request back. Once the clinic has the item, it answers 422 and the visitor
    has to call.
    """
    return actions.cancel_repair_request(database, tracking_code)
