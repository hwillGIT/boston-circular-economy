from api.dependencies import NO_DATABASE, CurrentDatabase
from fastapi import APIRouter, status
from impact import actions
from impact.models import ImpactTotals, OutcomeInput

router = APIRouter()


@router.post("/visit-outcomes", status_code=status.HTTP_204_NO_CONTENT, responses=NO_DATABASE)
def report_visit_outcome(report: OutcomeInput, database: CurrentDatabase) -> None:
    """Saves an anonymous answer to "Did it work out?". A visit gives one answer about each place."""
    actions.report_visit_outcome(database, report)


@router.get("/impact", responses=NO_DATABASE)
def get_impact(database: CurrentDatabase) -> ImpactTotals:
    """Gives points, credits, and badges for the whole city and for each ZIP code."""
    return actions.get_impact_totals(database)
