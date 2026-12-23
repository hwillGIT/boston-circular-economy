"""The routes behind the impact page: how a visit went, and what each neighborhood has achieved."""

from api.dependencies import NO_DATABASE, CurrentDatabase
from fastapi import APIRouter, status
from impact import actions
from impact.models import ImpactTotals, OutcomeInput

# Collects the routes in this file. `main.py` adds them to the server.
router = APIRouter()


@router.post("/visit-outcomes", status_code=status.HTTP_204_NO_CONTENT, responses=NO_DATABASE)
def report_visit_outcome(report: OutcomeInput, database: CurrentDatabase) -> None:
    """Saves an answer to "Did it work out?". Nobody has to say who they are. A second
    answer about the same place in the same visit replaces the first.
    """
    actions.report_visit_outcome(database, report)


@router.get("/impact", responses=NO_DATABASE)
def get_impact(database: CurrentDatabase) -> ImpactTotals:
    """Gives the points, credits, and badges of the whole city and of each ZIP code."""
    return actions.get_impact_totals(database)
