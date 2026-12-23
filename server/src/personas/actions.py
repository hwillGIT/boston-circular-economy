"""What the site can do with visits. No action here ever learns who the visitor is."""

from personas.models import PersonaVisitInput, UsageTotals
from personas.rules import build_usage
from personas.storage import PersonaStorage


def record_persona_visit(storage: PersonaStorage, visit: PersonaVisitInput) -> None:
    storage.personas.save_visit(visit)


def get_usage_totals(storage: PersonaStorage) -> UsageTotals:
    return build_usage(storage.personas.count_usage())
