"""The one place that decides where data comes from. Every route asks for it here, and none
of them knows whether it came from a database or from files.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Annotated

import config
from fastapi import Depends, status
from persistence.connection import DatabaseUnavailable
from persistence.database import Database, open_database
from persistence.place_files import PlaceFiles
from places.storage import PlaceList

from .answers import ErrorResponse
from .refusals import Refusal

# Tells readers of the documentation that a route can answer 503.
NO_DATABASE = {
    status.HTTP_503_SERVICE_UNAVAILABLE: {"model": ErrorResponse, "description": "No database is set up."}
}


def get_database() -> Iterator[Database]:
    """Opens the database for one request, and closes it afterwards.

    Without a database the visitor reads a friendly sentence. The error page of a crashed
    server would help nobody.
    """
    try:
        with open_database(config.DATABASE_URL) as database:
            yield database
    except DatabaseUnavailable:
        raise Refusal(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "SYS_503",
            "This part of the site is not available yet.",
        )


def get_place_list() -> Iterator[PlaceList]:
    """Hands over the list of places. It comes from the database, or from the files when no
    database is set up, so a new volunteer can see places without installing PostgreSQL.
    """
    if config.DATABASE_URL:
        with contextmanager(get_database)() as database:
            yield database.places
    else:
        yield PlaceFiles(config.DATA_DIR)


# Write this as the type of a parameter, and the route gets the database.
CurrentDatabase = Annotated[Database, Depends(get_database)]
# Write this as the type of a parameter, and the route gets the list of places.
CurrentPlaceList = Annotated[PlaceList, Depends(get_place_list)]
