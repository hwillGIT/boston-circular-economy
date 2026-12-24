"""Catches everything nobody expected, and tells it twice. The visitor reads a calm sentence. The
people who look after the site find the whole story in the log. The number of the request connects
the two. It travels in the answer, and the website keeps it off the screen.

`refusals.py` is for the times the site says no on purpose. This file is for the times something
breaks. `answers.py` says what both of them look like.
"""

import logging
from collections.abc import Awaitable, Callable

from fastapi import Request, Response, status

from .answers import ERROR_CODES, REQUEST_ID_HEADER, number_of, write_answer

# Where the whole story is written.
log = logging.getLogger("failures")


async def catch_failures(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    """Stands around the whole server, so no route has to remember it. It also sees what a
    decorator on a route cannot, such as a database connection that breaks before the route
    starts.

    It numbers every request, and puts the number on every answer, good or bad.
    """
    number = number_of(request)
    try:
        response = await call_next(request)
    except Exception as failure:
        # The name of the route's function, which leads straight to the code. The address of the
        # request could hold a tracking code, and those do not belong in a log.
        route = getattr(request.scope.get("endpoint"), "__name__", "a request without a route")
        log.error("Request %s: %s failed", number, route, exc_info=failure)
        # The answer says nothing about the cause, since that could give away how the server works
        # inside. A program should not send the request again by itself: the first one may have
        # been saved.
        return write_answer(
            request,
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            ERROR_CODES[status.HTTP_500_INTERNAL_SERVER_ERROR],
            "An unexpected error occurred",
        )
    response.headers[REQUEST_ID_HEADER] = number
    return response
