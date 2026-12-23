"""What a visitor can report, and what a neighborhood has earned with it."""

from dataclasses import dataclass
from enum import StrEnum
from uuid import UUID

from fields import Pounds, ZipCode
from pydantic import BaseModel, Field


class Outcome(StrEnum):
    """How a visit can end."""

    REPAIRED = "repaired"
    DONATED = "donated"
    UNRESOLVED = "unresolved"  # the visit did not work out


class OutcomeInput(BaseModel):
    """The answer to "Did it work out?"."""

    visit_id: UUID | None = Field(default=None, description="The visit that gives this answer.")
    place_id: str | None = Field(default=None, description="The place the answer is about.")
    # Where the visitor lives. This neighborhood gets the credit.
    zipcode: ZipCode
    # How it went.
    outcome: Outcome
    # How heavy the item was, if the visitor knows.
    weight_lb: Pounds | None = None


class Impact(BaseModel):
    """What people have achieved together."""

    # Items that work again.
    items_repaired: int
    # Items that found a new owner.
    items_donated: int
    # Visits that did not work out. They are part of the truth, so we count them too.
    visits_unresolved: int
    # Points for repairs and gifts. The rules are in `rules.py`.
    points: int
    credits: int = Field(description="One for each reported pound kept in use.")
    # Badges for reaching a round number, such as "50 items".
    badges: list[str]


class AreaImpact(Impact):
    """What people in one ZIP code have achieved together."""

    # The ZIP code.
    zipcode: str


class ImpactTotals(BaseModel):
    """Everything the impact page shows."""

    # The whole city together.
    total: Impact
    areas: list[AreaImpact] = Field(description="In ZIP code order. This is not a ranking.")
    areas_not_shown: int = Field(description="Areas with too few reports to show by name.")


@dataclass(frozen=True)
class AreaCount:
    """What was reported in one ZIP code, before any points are given."""

    # The ZIP code.
    zipcode: str
    # Items repaired.
    repaired: int
    # Items given away.
    donated: int
    # Visits that did not work out.
    unresolved: int
    # How much those items weighed together, as far as people told us.
    weight_lb: float

    @property
    def reports(self) -> int:
        """How many answers there were in total."""
        return self.repaired + self.donated + self.unresolved
