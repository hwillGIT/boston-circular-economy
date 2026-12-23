"""What a repair request holds, and what each reader may see of it.

The visitor and the clinic look at the same request and see different things. Each has a
model of its own here, so nothing private slips out by accident.
"""

from dataclasses import dataclass
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fields import Pounds, ZipCode
from pydantic import AwareDatetime, BaseModel, Field, StringConstraints, computed_field

from repairs.stages import CANCELLABLE, NEXT_STAGES, Stage

# One line of text, such as a brand. Spaces at the ends do not count.
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
# A few paragraphs, such as what is wrong with the item.
LongText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
# Anything that looks like an email address. Whether it really exists shows when someone
# writes to it.
Email = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
]


class RepairRequestInput(BaseModel):
    """What the form sends."""

    submission_id: UUID = Field(
        default_factory=uuid4,
        description="A random number for this submission. Send the same one when you try again.",
    )
    clinic_id: str = Field(description="The location id of a place listed by GET /clinics.")
    zipcode: ZipCode = Field(description="Where the visitor lives. Credits the repair to that area.")
    # What it is.
    item: ShortText
    # What is wrong with it.
    problem: LongText
    # What someone has tried already.
    already_tried: LongText | None = None
    # The brand, if the visitor knows it.
    brand: ShortText | None = None
    # The model, if the visitor knows it.
    model: ShortText | None = None
    # The year it was bought, if the visitor remembers.
    year_bought: int | None = Field(default=None, ge=1900, le=2100)
    # Whether the clinic may take pictures of the visitor.
    photos_allowed: bool = False
    # The visitor has to agree to this. A form without the tick is refused.
    waiver_accepted: Literal[True]
    # Who the clinic should ask for.
    name: ShortText
    # Where the clinic can write.
    email: Email
    # Where the clinic can call, if the visitor wants that.
    phone: ShortText | None = None


class StageChange(BaseModel):
    """One line in the history of a request."""

    # The stage it went to.
    stage: Stage
    # What the clinic wrote about it.
    note: str | None
    # When it happened.
    changed_at: datetime


class RepairRequestStatus(BaseModel):
    """What anyone with the tracking code can see. It never holds a name, an email address,
    or a phone number.
    """

    # The code, which the visitor keeps.
    tracking_code: str
    # The clinic it went to.
    clinic_id: str
    # The name of that clinic.
    clinic_name: str
    # What it is.
    item: str
    # Where it is now.
    stage: Stage
    # When the visitor is expected, once that is planned.
    appointment_at: datetime | None
    # Everything that happened, oldest first.
    history: list[StageChange]

    @computed_field
    @property
    def can_cancel(self) -> bool:
        """Whether the visitor can still take it back. The page shows the button only then."""
        return self.stage in CANCELLABLE


class ClinicRepairRequest(RepairRequestStatus):
    """What the clinic sees: everything above, the details of the item, and how to reach
    the visitor. The contact details disappear once the request is finished.
    """

    zipcode: str
    problem: str
    already_tried: str | None
    brand: str | None
    model: str | None
    year_bought: int | None
    photos_allowed: bool
    name: str | None
    email: str | None
    phone: str | None

    @computed_field
    @property
    def next_stages(self) -> list[Stage]:
        """The stages this request may go to next. The clinic's page makes a button for
        each, and so never has to know the rules.
        """
        return list(NEXT_STAGES[self.stage])


class StageChangeInput(BaseModel):
    """What a clinic sends to move a request along."""

    # The stage it should go to.
    stage: Stage
    appointment_at: AwareDatetime | None = Field(
        default=None, description="Required to schedule a request."
    )
    note: LongText | None = Field(
        default=None, description="Shown to the visitor. Required to close a request unfinished."
    )
    weight_lb: Pounds | None = Field(default=None, description="Saved when the item is fixed.")


@dataclass(frozen=True)
class LockedRequest:
    """A request that nobody else can change until we are done with it."""

    # Its number in the database.
    id: int
    # Where it is now.
    stage: Stage


class Clinic(BaseModel):
    """A place that takes repair requests through this site."""

    # The number of the place in our list of places.
    location_id: str
    # The name visitors see.
    name: str
