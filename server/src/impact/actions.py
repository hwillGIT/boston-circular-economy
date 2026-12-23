"""What the site can do with the results of visits and repairs: save them, and add them up."""

from impact.models import ImpactTotals, OutcomeInput
from impact.rules import build_totals
from impact.storage import ImpactStorage


def report_visit_outcome(storage: ImpactStorage, report: OutcomeInput) -> None:
    """Saves how a visit went."""
    with storage.transaction() as unit:
        unit.visit_outcomes.save(report)


def get_impact_totals(storage: ImpactStorage) -> ImpactTotals:
    """Adds up what every neighborhood has done so far."""
    return build_totals(storage.visit_outcomes.count_by_area())
