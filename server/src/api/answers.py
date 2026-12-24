"""Decides what every error answer of the server looks like. Think of a printed form: whatever went
wrong, the same five boxes are filled in, so whoever reads the answer knows where to look.

The form comes from the team's work in issue #51.

How this file works:

1. `ErrorResponse` is the form.
2. `ERROR_CODES` holds the team's names for the common problems.
3. `number_of` gives the number of a request, and `write_answer` fills in the form.
4. `answer_http_error` and `answer_invalid_input` use it for the times FastAPI says no.
   `refusals.py` and `failures.py` are for our own "no" and for things that break.
"""

from collections.abc import Mapping
from uuid import uuid4

from fastapi import Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException

# The label on every answer that holds the number of the request.
REQUEST_ID_HEADER = "X-Request-ID"

# The team's names for the common problems, by the number of the answer. A refusal with a reason of
# its own has a code of its own, which `refusals.py` gives it.
ERROR_CODES: dict[int, str] = {
    status.HTTP_422_UNPROCESSABLE_CONTENT: "INVALID_INPUT",
    status.HTTP_500_INTERNAL_SERVER_ERROR: "INTERNAL_SERVER_ERROR",
    status.HTTP_501_NOT_IMPLEMENTED: "SERVICE_UNAVAILABLE",
    status.HTTP_503_SERVICE_UNAVAILABLE: "LOCATION_DATA_UNAVAILABLE",
}


class ErrorResponse(BaseModel):
    """The form itself. Every error answer has these five parts."""

    # The name of the problem. The website looks it up in its catalog of errors.
    code: str = Field(description="The error code representing the type of error.")
    # A sentence for people who use the API without the website.
    message: str = Field(description="A human-readable message describing the error.")
    # The number of the request. When something broke, the same number stands in the log.
    request_id: str | None = Field(
        default=None, description="The unique identifier for the request that caused the error."
    )
    # Whether sending the request again can help, for example after a field is corrected.
    retryable: bool = Field(default=False, description="Indicates whether the error is retryable.")
    # Facts the website can fill in, such as the stage of a repair request.
    details: dict[str, str] | None = Field(
        default=None, description="Additional details about the error."
    )


# Tells readers of the documentation what any route can answer when something is wrong.
ERROR_ANSWERS = {
    status.HTTP_422_UNPROCESSABLE_CONTENT: {"model": ErrorResponse, "description": "Invalid input."},
    status.HTTP_500_INTERNAL_SERVER_ERROR: {"model": ErrorResponse, "description": "Unexpected error."},
}


def number_of(request: Request) -> str:
    """Gives the number of a request. The first one who asks hands it out, and it stays the same."""
    if not getattr(request.state, "request_id", None):
        request.state.request_id = str(uuid4())
    return request.state.request_id


def write_answer(
    request: Request,
    status_code: int,
    code: str,
    message: str,
    *,
    retryable: bool = False,
    details: Mapping[str, str] | None = None,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    """Fills in the form, and puts the number of the request on the label as well."""
    number = number_of(request)
    answer = ErrorResponse(
        code=code,
        message=message,
        request_id=number,
        retryable=retryable,
        details=dict(details) if details else None,
    )
    return JSONResponse(
        answer.model_dump(),
        status_code=status_code,
        headers={**(headers or {}), REQUEST_ID_HEADER: number},
    )


async def answer_http_error(request: Request, error: HTTPException) -> JSONResponse:
    """Writes the answer when a route or FastAPI itself says no, such as "Not Found" for an address
    nobody knows. A `Refusal` brings a code and facts of its own.
    """
    return write_answer(
        request,
        error.status_code,
        getattr(error, "code", None) or ERROR_CODES.get(error.status_code, "UNKNOWN_ERROR"),
        str(error.detail),
        details=getattr(error, "details", None),
        headers=error.headers,
    )


async def answer_invalid_input(request: Request, error: RequestValidationError) -> JSONResponse:
    """Writes the answer when a field is missing or wrong. Sending it again helps once the field is
    right. The answer leaves out what was typed, since that can hold a name or an email address.
    """
    return write_answer(
        request,
        status.HTTP_422_UNPROCESSABLE_CONTENT,
        ERROR_CODES[status.HTTP_422_UNPROCESSABLE_CONTENT],
        "Request validation failed",
        retryable=True,
    )
