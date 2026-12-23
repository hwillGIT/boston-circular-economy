"""The routes that count visits. They hear what a visitor was looking for, and never who
the visitor is.
"""

from api.dependencies import NO_DATABASE, CurrentDatabase
from fastapi import APIRouter, status
from personas import actions
from personas.models import PersonaVisitInput, UsageTotals

# Collects the routes in this file. `main.py` adds them to the server.
router = APIRouter()


@router.post("/persona-visits", status_code=status.HTTP_204_NO_CONTENT, responses=NO_DATABASE)
def save_persona_visit(visit: PersonaVisitInput, database: CurrentDatabase) -> None:
    """Saves a visit as it stands so far. The site sends it again whenever something
    changes, and it still counts once.
    """
    actions.record_persona_visit(database, visit)


@router.get("/persona-visits/totals", responses=NO_DATABASE)
def get_usage_totals(database: CurrentDatabase) -> UsageTotals:
    """Counts visits, searches, opened places, and contacts. It also shows at which
    question people changed their mind or gave up.
    """
    return actions.get_usage_totals(database)
