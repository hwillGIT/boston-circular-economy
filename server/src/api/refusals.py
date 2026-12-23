"""Translates "no" into an answer the website understands.

The rules of the site live elsewhere and know nothing about web pages. When one of them
refuses something, this file picks the right answer. A route joins in with
`@explains_refusals()`.

Every refusal has a code. The website looks that code up in `client/src/lib/errors/errorCatalog.ts`
and shows the product team's words for it. The sentence we send along is for people who use the API
without the website. `tests/test_error_catalog.py` fails when a refusal has no entry there.
"""

from collections.abc import Iterator, Mapping
from contextlib import contextmanager

from fastapi import HTTPException, Request, status
from fastapi.responses import JSONResponse
from places.actions import NoPlacesYet
from repairs.actions import UnknownClinic, UnknownRequest
from repairs.stages import (
    AppointmentNotInFuture,
    ClinicHasItem,
    ClosingReasonMissing,
    RequestFinished,
    StepNotAllowed,
)

# Every "no" the rules can give, with the number and the code that go with it.
REFUSALS: dict[type[Exception], tuple[int, str]] = {
    NoPlacesYet: (status.HTTP_503_SERVICE_UNAVAILABLE, "SYS_001"),
    UnknownRequest: (status.HTTP_404_NOT_FOUND, "RES_005"),
    UnknownClinic: (status.HTTP_404_NOT_FOUND, "RES_006"),
    RequestFinished: (status.HTTP_422_UNPROCESSABLE_CONTENT, "DOM_001"),
    ClinicHasItem: (status.HTTP_422_UNPROCESSABLE_CONTENT, "DOM_002"),
    StepNotAllowed: (status.HTTP_422_UNPROCESSABLE_CONTENT, "DOM_003"),
    AppointmentNotInFuture: (status.HTTP_422_UNPROCESSABLE_CONTENT, "DOM_004"),
    ClosingReasonMissing: (status.HTTP_422_UNPROCESSABLE_CONTENT, "DOM_005"),
}


class Refusal(HTTPException):
    """The site says no on purpose. Use this in `api/` in place of HTTPException, since it cannot be
    made without a code.
    """

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: Mapping[str, str] | None = None,
        headers: Mapping[str, str] | None = None,
    ) -> None:
        """Keeps the code, and the facts the website fills in, such as the stage of a request."""
        super().__init__(status_code, message, headers)
        self.code = code
        self.details = details


async def answer_refusal(request: Request, refusal: Refusal) -> JSONResponse:
    """Writes the answer. It has the fields of the answer in `failures.py`, except the reference
    code: nothing broke, so there is nothing to look up in the log.
    """
    return JSONResponse(
        {"code": refusal.code, "message": refusal.detail, "details": refusal.details},
        status_code=refusal.status_code,
        headers=refusal.headers,
    )


@contextmanager
def explains_refusals() -> Iterator[None]:
    """Watches over a route, and turns a refusal from the list above into an answer."""
    try:
        yield
    except tuple(REFUSALS) as refused:
        status_code, code = REFUSALS[type(refused)]
        raise Refusal(status_code, code, str(refused), getattr(refused, "details", None))
