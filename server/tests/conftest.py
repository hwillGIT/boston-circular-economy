"""Sets the stage for the tests: an empty database, a pretend browser, and a clinic that
already has a key.
"""

import os
import secrets
import sys
from pathlib import Path
from urllib.parse import quote

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from api.dependencies import get_database
from main import app
from persistence.connection import connect
from persistence.database import open_database
from repairs.actions import register_clinic


@pytest.fixture
def database_url():
    """Gives each test empty tables of its own, and throws them away afterwards. Tests can
    then never trip over each other's data.

    Set TEST_DATABASE_URL to run these tests. Without it they are skipped.
    """
    url = os.environ.get("TEST_DATABASE_URL")
    if not url:
        pytest.skip("Set TEST_DATABASE_URL to a PostgreSQL database to run this test.")
    schema = f"test_{secrets.token_hex(6)}"
    separator = "&" if "?" in url else "?"
    schema_url = f"{url}{separator}options={quote(f'-csearch_path={schema}')}"
    with connect(url) as admin:
        admin.execute(f"CREATE SCHEMA {schema}")
        with open_database(schema_url) as database:
            database.create_tables()
        yield schema_url
        admin.execute(f"DROP SCHEMA {schema} CASCADE")


@pytest.fixture
def connection(database_url):
    """A direct line to the database, for looking at things the server itself never shows."""
    with connect(database_url) as connection:
        yield connection


@pytest.fixture
def database(database_url):
    """The same filing cabinet that the server uses."""
    with open_database(database_url) as database:
        yield database


@pytest.fixture
def client(database_url):
    """A pretend browser. It talks to the real server code, which uses the test database."""

    def override():
        """Hands the test database to every route."""
        with open_database(database_url) as database:
            yield database

    app.dependency_overrides[get_database] = override
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def clinic(database):
    """Signs in as the Roslindale clinic."""
    return {"Authorization": f"Bearer {register_clinic(database, 'roslindale', 'Roslindale Fix-It Clinic')}"}
