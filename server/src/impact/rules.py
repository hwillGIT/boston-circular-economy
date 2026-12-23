"""How a neighborhood earns points, credits, and badges. People earn them together, and
nobody earns them alone.

Change the numbers here. The totals are worked out fresh each time someone looks, so a new
rule counts for everything that was reported before as well.
"""

from collections.abc import Iterable

from impact.models import AreaCount, AreaImpact, Impact, ImpactTotals, Outcome

# Points for each item. A repair is worth more, because it takes someone's time and skill.
POINTS = {Outcome.REPAIRED: 10, Outcome.DONATED: 5}

# One credit for each pound that stays in use.
CREDITS_PER_POUND = 1

# How many items a neighborhood has to save for each badge.
BADGES = ((10, "10 items"), (50, "50 items"), (100, "100 items"), (500, "500 items"))

# A neighborhood gets its own line from this many reports on. With only one or two, a
# neighbor could guess who it was. Until then they count in the city total.
MINIMUM_REPORTS = 5


def points(repaired: int, donated: int) -> int:
    """Gives the points for these items."""
    return repaired * POINTS[Outcome.REPAIRED] + donated * POINTS[Outcome.DONATED]


def credits(weight_lb: float) -> int:
    """Gives the credits for this weight, in whole numbers."""
    return round(weight_lb * CREDITS_PER_POUND)


def badges(items: int) -> list[str]:
    """Gives every badge earned so far, smallest first."""
    return [name for needed, name in BADGES if items >= needed]


def build_totals(areas: list[AreaCount]) -> ImpactTotals:
    """Adds everything up for the impact page, and leaves out neighborhoods with too few reports."""
    shown = [area for area in areas if area.reports >= MINIMUM_REPORTS]
    return ImpactTotals(
        total=Impact(**_impact(areas)),
        areas=[AreaImpact(zipcode=area.zipcode, **_impact([area])) for area in shown],
        areas_not_shown=len(areas) - len(shown),
    )


def _impact(areas: Iterable[AreaCount]) -> dict:
    """Adds up one or more neighborhoods."""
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
