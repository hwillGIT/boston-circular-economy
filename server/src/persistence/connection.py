"""Opens the door to PostgreSQL. Nothing outside this folder talks to the database, and
nothing outside this folder contains SQL.
"""

from collections.abc import Iterator
from contextlib import contextmanager

import psycopg
from psycopg.rows import dict_row

# An open line to the database. Each row comes back as a dictionary, so the code can ask for
# a column by name.
Connection = psycopg.Connection[dict]


class DatabaseUnavailable(Exception):
    """There is no database, or it does not answer."""


@contextmanager
def connect(url: str | None) -> Iterator[Connection]:
    """Opens a line for as long as the `with` block runs. It gives up after five seconds,
    because a visitor will not wait any longer.
    """
    if not url:
        raise DatabaseUnavailable
    try:
        connection = psycopg.connect(url, autocommit=True, row_factory=dict_row, connect_timeout=5)
    except psycopg.OperationalError as error:
        raise DatabaseUnavailable from error
    with connection:
        yield connection
