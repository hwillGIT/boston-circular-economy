"""How an area earns points, credits, and badges. An area earns them; a person never does.

Change the numbers here. Totals are worked out from the saved outcomes each time they are read, so a
new rule also applies to everything already reported.
"""

from collections.abc import Iterable

from impact.models import AreaCount, AreaImpact, Impact, ImpactTotals, Outcome

POINTS = {Outcome.REPAIRED: 10, Outcome.DONATED: 5}

# One credit for each pound kept in use.
CREDITS_PER_POUND = 1

# Items kept in use, and the badge an area earns when it reaches that number.
BADGES = ((10, "10 items"), (50, "50 items"), (100, "100 items"), (500, "500 items"))

# An area appears by name once it has this many reports. Until then it counts in the city total only.
MINIMUM_REPORTS = 5


def points(repaired: int, donated: int) -> int:
    return repaired * POINTS[Outcome.REPAIRED] + donated * POINTS[Outcome.DONATED]


def credits(weight_lb: float) -> int:
    return round(weight_lb * CREDITS_PER_POUND)


def badges(items: int) -> list[str]:
    return [name for needed, name in BADGES if items >= needed]


def build_totals(areas: list[AreaCount]) -> ImpactTotals:
    shown = [area for area in areas if area.reports >= MINIMUM_REPORTS]
    return ImpactTotals(
        total=Impact(**_impact(areas)),
        areas=[AreaImpact(zipcode=area.zipcode, **_impact([area])) for area in shown],
        areas_not_shown=len(areas) - len(shown),
    )


def _impact(areas: Iterable[AreaCount]) -> dict:
    areas = list(areas)
    repaired = sum(area.repaired for area in areas)
    donated = sum(area.donated for area in areas)
    return {
        "items_repaired": repaired,
        "items_donated": donated,
        "visits_unresolved": sum(area.unresolved for area in areas),
        "points": points(repaired, donated),
        "credits": credits(sum(area.weight_lb for area in areas)),
        "badges": badges(repaired + donated),
    }
