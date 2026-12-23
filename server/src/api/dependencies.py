"""The one place that decides where data comes from. Every route asks for it here."""

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Annotated

import config
from fastapi import Depends, HTTPException, status
from persistence.connection import DatabaseUnavailable
from persistence.database import Database, open_database
from persistence.place_files import PlaceFiles
from places.storage import PlaceList

NO_DATABASE = {status.HTTP_503_SERVICE_UNAVAILABLE: {"description": "No database is set up."}}


def get_database() -> Iterator[Database]:
    """Opens the database for one request. Answers 503 when there is none to reach."""
    try:
        with open_database(config.DATABASE_URL) as database:
            yield database
    except DatabaseUnavailable:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "This part of the site is not available yet."
        )


def get_place_list() -> Iterator[PlaceList]:
    """Gives the places in the database, or those in the ETL files when DATABASE_URL is not set."""
    if config.DATABASE_URL:
        with contextmanager(get_database)() as database:
            yield database.places
    else:
        yield PlaceFiles(config.DATA_DIR)


CurrentDatabase = Annotated[Database, Depends(get_database)]
CurrentPlaceList = Annotated[PlaceList, Depends(get_place_list)]
