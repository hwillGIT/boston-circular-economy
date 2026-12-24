"""The routes for clinics. Every call brings the clinic's own key, and the key opens that
clinic's requests and no others.
"""

from typing import Annotated

from api.answers import ErrorResponse
from api.dependencies import NO_DATABASE, CurrentDatabase
from api.public.repair_requests import UNKNOWN_CODE
from api.refusals import Refusal, explains_refusals
from fastapi import APIRouter, Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from repairs import actions
from repairs.models import Clinic, ClinicRepairRequest, StageChangeInput
from repairs.stages import ChangedBy

# Collects the routes in this file. `main.py` adds them to the server.
router = APIRouter()


def get_clinic(
    database: CurrentDatabase,
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))
    ],
) -> Clinic:
    """Finds out which clinic is calling, from its key.

    A missing key and a wrong key get the same answer. Anyone who is guessing learns nothing
    from it.
    """
    clinic = actions.find_clinic_by_key(database, credentials.credentials) if credentials else None
    if clinic is None:
        raise Refusal(
            status.HTTP_401_UNAUTHORIZED,
            "AUTH_401",
            "This clinic key does not work.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return clinic


# Write this as the type of a parameter, and only a clinic with a working key gets in.
CurrentClinic = Annotated[Clinic, Depends(get_clinic)]
# Tells readers of the documentation that a route can answer 401.
WRONG_KEY = {
    status.HTTP_401_UNAUTHORIZED: {
        "model": ErrorResponse,
        "description": "The clinic key is missing or wrong.",
    }
}


@router.get("/repair-requests", responses={**NO_DATABASE, **WRONG_KEY})
def list_repair_requests(clinic: CurrentClinic, database: CurrentDatabase) -> list[ClinicRepairRequest]:
    """Lists the requests that were sent to this clinic, oldest first."""
    return actions.list_clinic_requests(database, clinic.location_id)


@router.post(
    "/repair-requests/{tracking_code}/stage",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={**NO_DATABASE, **WRONG_KEY, **UNKNOWN_CODE},
)
@explains_refusals()
def change_repair_request_stage(
    tracking_code: str, change: StageChangeInput, clinic: CurrentClinic, database: CurrentDatabase
) -> None:
    """Moves a request to one of its `next_stages`. Any other stage gets a 422 with the reason."""
    actions.change_repair_stage(
        database, tracking_code, change, ChangedBy.CLINIC, clinic_id=clinic.location_id
    )
