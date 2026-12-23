"""Which usage totals may be shown."""

from personas.models import UsageCounts, UsageTotals

# A persona or an area is listed once it has this many visits. Until then it counts in the total only.
MINIMUM_VISITS = 5


def build_usage(counts: UsageCounts) -> UsageTotals:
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
