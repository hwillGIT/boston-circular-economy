"""What a repair request holds, and what each reader of it may see."""

from dataclasses import dataclass
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fields import Pounds, ZipCode
from pydantic import AwareDatetime, BaseModel, Field, StringConstraints, computed_field

from repairs.stages import CANCELLABLE, NEXT_STAGES, Stage

ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
LongText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
Email = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
]


class RepairRequestInput(BaseModel):
    submission_id: UUID = Field(
        default_factory=uuid4,
        description="A random number for this submission. Send the same one when you try again.",
    )
    clinic_id: str = Field(description="The location id of a place listed by GET /clinics.")
    zipcode: ZipCode = Field(description="Where the visitor lives. Credits the repair to that area.")
    item: ShortText
    problem: LongText
    already_tried: LongText | None = None
    brand: ShortText | None = None
    model: ShortText | None = None
    year_bought: int | None = Field(default=None, ge=1900, le=2100)
    photos_allowed: bool = False
    waiver_accepted: Literal[True]
    name: ShortText
    email: Email
    phone: ShortText | None = None


class StageChange(BaseModel):
    stage: Stage
    note: str | None
    changed_at: datetime


class RepairRequestStatus(BaseModel):
    """What anyone with the tracking code can see. It never holds a name, email, or phone number."""

    tracking_code: str
    clinic_id: str
    clinic_name: str
    item: str
    stage: Stage
    appointment_at: datetime | None
    history: list[StageChange]

    @computed_field
    @property
    def can_cancel(self) -> bool:
        return self.stage in CANCELLABLE


class ClinicRepairRequest(RepairRequestStatus):
    """What the clinic sees. The contact fields are empty once the request is finished."""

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
        return list(NEXT_STAGES[self.stage])


class StageChangeInput(BaseModel):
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
    """A request that no one else can change until the current transaction ends."""

    id: int
    stage: Stage


class Clinic(BaseModel):
    location_id: str
    name: str
