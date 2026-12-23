"""The shapes of the questions and answers of the public routes. The website gets its own
types from here, so both sides always agree.
"""

from typing import Literal

from contracts.domain import Address, Availability, Contact, Location, Service
from pydantic import BaseModel, Field


class SearchResult(BaseModel):
    """One place, the way the website receives it."""

    id: str = Field(
        ...,
        description=(
            "Opaque application-level location identifier."
        ),
    )
    # What the place is called.
    name: str
    # How far north it is, in degrees.
    lat: float
    # How far east it is, in degrees. Boston's are negative, since it lies west of London.
    lon: float
    # Where it is.
    address: Address
    # Everything it does, and for which kinds of items.
    services: list[Service]
    # How to reach it.
    contact: Contact
    # When it is open.
    availability: Availability
    # The day someone last checked these details, if anyone did.
    last_verified: str | None = None

    @classmethod
    def from_location(cls, location: Location) -> "SearchResult":
        """Makes the answer from a place in our own data."""
        return cls(**location.model_dump())

class SearchResponse(BaseModel):
    """The answer to a search. The list sits inside an object, so we can add something next
    to it later without breaking the website.
    """

    results: list[SearchResult] = Field(
        default_factory=list,
        description="A list of search results matching the search criteria.",
    )

class FeedbackInput(BaseModel):
    """What a visitor can tell us."""

    reaction: Literal["like", "dislike"] = Field(
        ..., description="The user's reaction, either 'like' or 'dislike'."
    )
    message: str | None = Field(
        default=None, description="The feedback message from the user."
    )
