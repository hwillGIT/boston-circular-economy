"""Catches everything nobody expected, and tells it twice. The visitor reads a calm sentence. The
people who look after the site find the whole story in the log. A reference code connects the two. It
travels in the answer, and the website keeps it off the screen.

`refusals.py` is for the times the site says no on purpose. This file is for the times something
breaks.
"""

import logging
from collections.abc import Awaitable, Callable
from secrets import token_hex

from fastapi import Request, Response, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel

# Where the whole story is written.
log = logging.getLogger("failures")


class FailureAnswer(BaseModel):
    """What the browser receives. It says nothing about the cause, since that could give away how
    the server works inside.
    """

    # The code of this problem in the website's catalog of errors.
    code: str = "SYS_500"
    # The same problem, for people who use the API without the website.
    message: str = "Something went wrong on our side. Try again in a few minutes."
    # The reference code. The same one stands in the log.
    request_id: str
    # Whether a program should send the request again by itself. It should not, because the first
    # one may have been saved.
    retryable: bool = False
    # Which parts of the input were wrong. After a failure there are none to name.
    details: dict[str, str] | None = None


async def catch_failures(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    """Stands around the whole server, so no route has to remember it. It also sees what a
    decorator on a route cannot, such as a database connection that breaks before the route
    starts.
    """
    try:
        return await call_next(request)
    except Exception as failure:
        # Someone may have numbered this request already. Then we keep that number.
        reference = getattr(request.state, "request_id", None) or token_hex(4)
        # The name of the route's function, which leads straight to the code. The address of the
        # request could hold a tracking code, and those do not belong in a log.
        route = getattr(request.scope.get("endpoint"), "__name__", "a request without a route")
        log.error("Reference %s: %s failed", reference, route, exc_info=failure)
        return JSONResponse(
            FailureAnswer(request_id=reference).model_dump(),
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            headers={"X-Request-ID": reference},
        )
