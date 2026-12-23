"""Opens PostgreSQL. Nothing outside this folder imports the driver or contains SQL."""

from collections.abc import Iterator
from contextlib import contextmanager

import psycopg
from psycopg.rows import dict_row

# Rows come back as dictionaries, and each `with connection.transaction()` block saves as one unit.
Connection = psycopg.Connection[dict]


class DatabaseUnavailable(Exception):
    """No database is configured, or it cannot be reached."""


@contextmanager
def connect(url: str | None) -> Iterator[Connection]:
    if not url:
        raise DatabaseUnavailable
    try:
        connection = psycopg.connect(url, autocommit=True, row_factory=dict_row, connect_timeout=5)
    except psycopg.OperationalError as error:
        raise DatabaseUnavailable from error
    with connection:
        yield connection
