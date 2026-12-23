"""Turns a refusal from the business rules into the answer a caller gets. Routes add `@explains_refusals()`."""

from collections.abc import Iterator
from contextlib import contextmanager

from fastapi import HTTPException, status
from places.actions import NoPlacesYet


@contextmanager
def explains_refusals() -> Iterator[None]:
    try:
        yield
    except NoPlacesYet:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Location data is not available yet."
        )
