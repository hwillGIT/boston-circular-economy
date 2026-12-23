"""What the site records about its visitors: their answers and actions, never who they are."""

from dataclasses import dataclass
from typing import Annotated, Literal
from uuid import UUID

from contracts.domain import ItemCategory
from fields import ZipCode
from pydantic import AfterValidator, BaseModel, Field, model_validator

Question = Literal[
    "goal", "item_condition", "intent", "item_categories", "repair_mode", "priority", "travel_mode",
    "willing_miles",
]
EngagementKind = Literal["search", "place_opened", "call", "directions", "website"]


class Persona(BaseModel):
    """One set of preferences and responses. Visitors who answer alike have the same persona."""

    goal: Literal["repair", "reuse", "circular", "recycle"] | None = None
    item_condition: Literal["working", "broken"] | None = None
    intent: Literal["keep", "pass-on"] | None = None
    item_categories: Annotated[
        list[ItemCategory], AfterValidator(lambda items: sorted(set(items)))
    ] = []
    repair_mode: Literal["event", "shop"] | None = None
    priority: Literal["money", "time"] | None = None
    travel_mode: Literal["walk", "transit", "bike", "drive"] | None = None
    willing_miles: int | None = Field(default=None, ge=1, le=50)


class Choice(BaseModel):
    """One answer as it was given. A visitor who changes their mind gives a second one."""

    question: Question
    answer: str = Field(description="Item categories are separated by commas.")

    @model_validator(mode="after")
    def _must_be_an_answer_a_persona_can_have(self) -> Choice:
        many = self.question == "item_categories"
        Persona.model_validate({self.question: self.answer.split(",") if many else self.answer})
        return self


class Engagement(BaseModel):
    kind: EngagementKind
    place_id: str | None = None
    times: int = Field(ge=1, le=1000)


class PersonaVisitInput(BaseModel):
    # The id is in the body and not in the address, because access logs keep the address of each
    # request next to the network address it came from.
    visit_id: UUID = Field(description="A random number the browser forgets when its tab closes.")
    persona: Persona | None = Field(default=None, description="Left out until the visitor searches.")
    zipcode: ZipCode | None = None
    choices: list[Choice] = Field(
        default=[], max_length=500, description="Every answer so far, in the order it was given."
    )
    engagements: list[Engagement] = Field(default=[], max_length=500)


class Usage(BaseModel):
    visits: int
    searches: int
    places_opened: int
    contacts: int = Field(description="Calls, directions, and website visits.")
    outcomes_reported: int


class PersonaUsage(Usage):
    persona: Persona


class AreaUsage(Usage):
    zipcode: str


class QuestionUsage(BaseModel):
    """What visitors did at one question."""

    question: Question
    answered: int = Field(description="Visits that answered it.")
    changed: int = Field(description="Visits that answered it more than once.")
    left_after: int = Field(description="Visits that ended here, without a search.")


@dataclass(frozen=True)
class UsageCounts:
    """Everything the visits add up to, before any rule is applied."""

    total: Usage
    personas: list[PersonaUsage]
    areas: list[AreaUsage]
    questions: list[QuestionUsage]


class UsageTotals(BaseModel):
    total: Usage
    personas: list[PersonaUsage] = Field(description="Most visits first.")
    personas_not_shown: int
    areas: list[AreaUsage] = Field(description="In ZIP code order. This is not a ranking.")
    areas_not_shown: int
    questions: list[QuestionUsage] = Field(description="Most answered first.")
