from api.dependencies import NO_DATABASE, CurrentDatabase
from fastapi import APIRouter, status
from personas import actions
from personas.models import PersonaVisitInput, UsageTotals

router = APIRouter()


@router.post("/persona-visits", status_code=status.HTTP_204_NO_CONTENT, responses=NO_DATABASE)
def save_persona_visit(visit: PersonaVisitInput, database: CurrentDatabase) -> None:
    """Saves a visit as it stands so far. Send it again whenever the visit changes."""
    actions.record_persona_visit(database, visit)


@router.get("/persona-visits/totals", responses=NO_DATABASE)
def get_usage_totals(database: CurrentDatabase) -> UsageTotals:
    """Counts visits, searches, opened places, and contacts, and what visitors did at each question."""
    return actions.get_usage_totals(database)
