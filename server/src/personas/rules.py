"""Decides which counts may be shown. A count that is too small could point at one person."""

from personas.models import UsageCounts, UsageTotals

# A persona or a neighborhood gets its own line from this many visits on. Until then it only
# counts in the total.
MINIMUM_VISITS = 5


def build_usage(counts: UsageCounts) -> UsageTotals:
    """Leaves out the lines that are too small, and puts the rest in order."""
    personas = [persona for persona in counts.personas if persona.visits >= MINIMUM_VISITS]
    areas = [area for area in counts.areas if area.visits >= MINIMUM_VISITS]
    return UsageTotals(
        total=counts.total,
        personas=sorted(personas, key=lambda persona: -persona.visits),
        personas_not_shown=len(counts.personas) - len(personas),
        areas=sorted(areas, key=lambda area: area.zipcode),
        areas_not_shown=len(counts.areas) - len(areas),
        questions=sorted(counts.questions, key=lambda question: -question.answered),
    )
