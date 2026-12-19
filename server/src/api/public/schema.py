"""Request and response models of the public API.

FastAPI turns these models into the OpenAPI schema that
`scripts/export_openapi.py` writes for the client.
"""

from typing import Literal

from contracts.domain import Address, Availability, Contact, Location, Service
from pydantic import BaseModel, Field


class SearchResult(BaseModel):
    """Describes one location in a search response.

    The fields match `contracts.domain.Location`. Every field is required
    except `last_verified`, which defaults to `None`.

    Example:
        >>> from contracts.domain import Address, Availability, Contact, Location
        >>> location = Location(
        ...     id="a1", name="Repair Cafe", lat=42.36, lon=-71.06,
        ...     address=Address(city="Boston"), contact=Contact(),
        ...     services=[], availability=Availability(),
        ... )
        >>> result = SearchResult.from_location(location)
        >>> result.id, result.address.city, result.last_verified
        ('a1', 'Boston', None)
    """

    id: str = Field(
        ...,
        description=(
            "Opaque application-level location identifier."
        ),
    )
    name: str
    lat: float
    lon: float
    address: Address
    services: list[Service]
    contact: Contact
    availability: Availability
    last_verified: str | None = None

    @classmethod
    def from_location(cls, location: Location) -> "SearchResult":
        """Build a result from a stored location.

        Args:
            location: Comes from the extract, transform, load (ETL) output.

        Returns:
            A new `SearchResult` that carries every field of `location`.
        """
        # The dump holds the same field names as this model, so the keyword
        # expansion fills each field.
        return cls(**location.model_dump())

class SearchResponse(BaseModel):
    """Shapes the body of the search response.

    Example:
        >>> SearchResponse().model_dump()
        {'results': []}
    """

    results: list[SearchResult] = Field(
        default_factory=list,
        description="A list of search results matching the search criteria.",
    )

class FeedbackInput(BaseModel):
    """Shapes the body of a feedback submission.

    `reaction` is required. `message` defaults to `None`. A key beyond these
    two is dropped during validation. A `reaction` outside `like` and
    `dislike` raises `pydantic.ValidationError`, which FastAPI answers with
    status 422.

    Example:
        >>> FeedbackInput(reaction="like")
        FeedbackInput(reaction='like', message=None)
        >>> FeedbackInput(reaction="dislike", message="Closed", extra=1).model_dump()
        {'reaction': 'dislike', 'message': 'Closed'}
    """

    reaction: Literal["like", "dislike"] = Field(
        ..., description="The user's reaction, either 'like' or 'dislike'."
    )
    message: str | None = Field(
        default=None, description="The feedback message from the user."
    )
