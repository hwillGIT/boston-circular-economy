"""Turns a refusal from the business rules into the answer a caller gets. Routes add `@explains_refusals()`."""

from collections.abc import Iterator
from contextlib import contextmanager

from fastapi import HTTPException, status
from places.actions import NoPlacesYet
from repairs.actions import UnknownClinic, UnknownRequest
from repairs.stages import StageChangeRefused


@contextmanager
def explains_refusals() -> Iterator[None]:
    try:
        yield
    except NoPlacesYet:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Location data is not available yet."
        )
    except UnknownClinic:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, "This place does not receive repair requests here."
        )
    except UnknownRequest:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "We do not have a request with this code.")
    except StageChangeRefused as refused:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(refused))
