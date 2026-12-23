"""Translates "no" into something a visitor can read.

The rules of the site live elsewhere and know nothing about web pages. When one of them
refuses something, this file picks the right answer and the right sentence. A route joins in
with `@explains_refusals()`.
"""

from collections.abc import Iterator
from contextlib import contextmanager

from fastapi import HTTPException, status
from places.actions import NoPlacesYet
from repairs.actions import UnknownClinic, UnknownRequest
from repairs.stages import StageChangeRefused


@contextmanager
def explains_refusals() -> Iterator[None]:
    """Watches over a route, and turns a refusal into an answer.

    - No places loaded yet: 503, because it will work later.
    - An unknown clinic or tracking code: 404.
    - A change that is not allowed: 422, with the reason in plain words.
    """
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
