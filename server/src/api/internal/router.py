"""Routes for clinics. Each call carries the clinic's own key and reaches that clinic's requests only."""

from typing import Annotated

from api.dependencies import NO_DATABASE, CurrentDatabase
from api.public.repair_requests import UNKNOWN_CODE
from api.refusals import explains_refusals
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from repairs import actions
from repairs.models import Clinic, ClinicRepairRequest, StageChangeInput
from repairs.stages import ChangedBy

router = APIRouter()


def get_clinic(
    database: CurrentDatabase,
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))
    ],
) -> Clinic:
    clinic = actions.find_clinic_by_key(database, credentials.credentials) if credentials else None
    if clinic is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "This clinic key does not work.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return clinic


CurrentClinic = Annotated[Clinic, Depends(get_clinic)]
WRONG_KEY = {status.HTTP_401_UNAUTHORIZED: {"description": "The clinic key is missing or wrong."}}


@router.get("/repair-requests", responses={**NO_DATABASE, **WRONG_KEY})
def list_repair_requests(clinic: CurrentClinic, database: CurrentDatabase) -> list[ClinicRepairRequest]:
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
    """Moves a request to one of its `next_stages`. Answers 422 for any other stage."""
    actions.change_repair_stage(
        database, tracking_code, change, ChangedBy.CLINIC, clinic_id=clinic.location_id
    )
