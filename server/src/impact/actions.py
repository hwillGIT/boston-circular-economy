"""What the site can do with the results of visits and repairs."""

from impact.models import ImpactTotals, OutcomeInput
from impact.rules import build_totals
from impact.storage import ImpactStorage


def report_visit_outcome(storage: ImpactStorage, report: OutcomeInput) -> None:
    storage.visit_outcomes.save(report)


def get_impact_totals(storage: ImpactStorage) -> ImpactTotals:
    return build_totals(storage.visit_outcomes.count_by_area())
