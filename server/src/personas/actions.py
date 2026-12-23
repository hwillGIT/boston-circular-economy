"""What the site can do with visits: save them, and count them. No action here ever learns
who a visitor is.
"""

from personas.models import PersonaVisitInput, UsageTotals
from personas.rules import build_usage
from personas.storage import PersonaStorage


def record_persona_visit(storage: PersonaStorage, visit: PersonaVisitInput) -> None:
    """Saves a visit as it stands so far."""
    with storage.transaction() as unit:
        unit.personas.save_visit(visit)


def get_usage_totals(storage: PersonaStorage) -> UsageTotals:
    """Counts how the site is used."""
    return build_usage(storage.personas.count_usage())
