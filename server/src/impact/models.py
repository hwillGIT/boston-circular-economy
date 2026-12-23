"""What a visitor can report, and what an area has earned."""

from dataclasses import dataclass
from enum import StrEnum
from uuid import UUID

from fields import Pounds, ZipCode
from pydantic import BaseModel, Field


class Outcome(StrEnum):
    REPAIRED = "repaired"
    DONATED = "donated"
    UNRESOLVED = "unresolved"  # the visit did not work out


class OutcomeInput(BaseModel):
    visit_id: UUID | None = Field(default=None, description="The visit that gives this answer.")
    place_id: str | None = Field(default=None, description="The place the answer is about.")
    zipcode: ZipCode
    outcome: Outcome
    weight_lb: Pounds | None = None


class Impact(BaseModel):
    items_repaired: int
    items_donated: int
    visits_unresolved: int
    points: int
    credits: int = Field(description="One for each reported pound kept in use.")
    badges: list[str]


class AreaImpact(Impact):
    zipcode: str


class ImpactTotals(BaseModel):
    total: Impact
    areas: list[AreaImpact] = Field(description="In ZIP code order. This is not a ranking.")
    areas_not_shown: int = Field(description="Areas with too few reports to show by name.")


@dataclass(frozen=True)
class AreaCount:
    """What one ZIP code reported, before any rule is applied."""

    zipcode: str
    repaired: int
    donated: int
    unresolved: int
    weight_lb: float

    @property
    def reports(self) -> int:
        return self.repaired + self.donated + self.unresolved
