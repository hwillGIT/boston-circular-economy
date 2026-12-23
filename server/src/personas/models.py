"""What we remember about visits: the answers people gave and what they did, and never who
they are.

A persona is a set of answers. Two people who answer alike have the same persona, a bit like
two people who order the same coffee.
"""

from dataclasses import dataclass
from typing import Annotated, Literal
from uuid import UUID

from contracts.domain import ItemCategory
from fields import ZipCode
from pydantic import AfterValidator, BaseModel, Field, model_validator

# Every question a visitor can answer. The names match the fields of `Persona`.
Question = Literal[
    "goal", "item_condition", "intent", "item_categories", "repair_mode", "priority", "travel_mode",
    "willing_miles",
]
# Everything a visitor can do that we count.
EngagementKind = Literal["search", "place_opened", "call", "directions", "website"]


class Persona(BaseModel):
    """One set of answers. A question that was not answered stays empty."""

    # What they want to do.
    goal: Literal["repair", "reuse", "circular", "recycle"] | None = None
    # Whether the item still works.
    item_condition: Literal["working", "broken"] | None = None
    # Whether they want to keep it.
    intent: Literal["keep", "pass-on"] | None = None
    # What kinds of items they have. The order does not matter, so the list is sorted.
    # "Shoes and books" is then the same persona as "books and shoes".
    item_categories: Annotated[
        list[ItemCategory], AfterValidator(lambda items: sorted(set(items)))
    ] = []
    # A free event or a paid shop.
    repair_mode: Literal["event", "shop"] | None = None
    # What matters most to them.
    priority: Literal["money", "time"] | None = None
    # How they get around.
    travel_mode: Literal["walk", "transit", "bike", "drive"] | None = None
    # How far they would go.
    willing_miles: int | None = Field(default=None, ge=1, le=50)


class Choice(BaseModel):
    """One answer, the moment it was given. Someone who changes their mind gives a second
    one, and we keep both.
    """

    # The question it belongs to.
    question: Question
    answer: str = Field(description="Item categories are separated by commas.")

    @model_validator(mode="after")
    def _must_be_an_answer_a_persona_can_have(self) -> Choice:
        """Refuses an answer that does not exist, such as "banana" to "How do you get
        around?". Without this check, anyone could store any text here.
        """
        many = self.question == "item_categories"
        Persona.model_validate({self.question: self.answer.split(",") if many else self.answer})
        return self


class Engagement(BaseModel):
    """Something a visitor did, and how often."""

    # What they did.
    kind: EngagementKind
    # The place it was about, if there was one.
    place_id: str | None = None
    # How often in this visit.
    times: int = Field(ge=1, le=1000)


class PersonaVisitInput(BaseModel):
    """One visit, from opening the site to closing the tab."""

    # The number travels in the message and not in the web address. Servers write down every
    # address together with the network address it came from, and those two should never sit
    # side by side.
    visit_id: UUID = Field(description="A random number the browser forgets when its tab closes.")
    persona: Persona | None = Field(default=None, description="Left out until the visitor searches.")
    # The neighborhood they searched in, if they gave a ZIP code.
    zipcode: ZipCode | None = None
    choices: list[Choice] = Field(
        default=[], max_length=500, description="Every answer so far, in the order it was given."
    )
    # Everything they did.
    engagements: list[Engagement] = Field(default=[], max_length=500)


class Usage(BaseModel):
    """How often things happened."""

    # Visits.
    visits: int
    # Searches.
    searches: int
    # Times someone opened a place to read more.
    places_opened: int
    contacts: int = Field(description="Calls, directions, and website visits.")
    # Answers to "Did it work out?".
    outcomes_reported: int


class PersonaUsage(Usage):
    """How often things happened among visitors with the same persona."""

    # The persona.
    persona: Persona


class AreaUsage(Usage):
    """How often things happened among visitors from one ZIP code."""

    # The ZIP code.
    zipcode: str


class QuestionUsage(BaseModel):
    """What happened at one question. This is where we see which question makes people leave."""

    # The question.
    question: Question
    answered: int = Field(description="Visits that answered it.")
    changed: int = Field(description="Visits that answered it more than once.")
    left_after: int = Field(description="Visits that ended here, without a search.")


@dataclass(frozen=True)
class UsageCounts:
    """Everything the visits add up to, before we decide what may be shown."""

    # All visits together.
    total: Usage
    # A line for each persona.
    personas: list[PersonaUsage]
    # A line for each ZIP code.
    areas: list[AreaUsage]
    # A line for each question.
    questions: list[QuestionUsage]


class UsageTotals(BaseModel):
    """What may be shown to everyone."""

    # All visits together.
    total: Usage
    personas: list[PersonaUsage] = Field(description="Most visits first.")
    # Personas with too few visits to show.
    personas_not_shown: int
    areas: list[AreaUsage] = Field(description="In ZIP code order. This is not a ranking.")
    # ZIP codes with too few visits to show.
    areas_not_shown: int
    questions: list[QuestionUsage] = Field(description="Most answered first.")
