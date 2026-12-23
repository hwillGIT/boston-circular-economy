"""Breaks the server on purpose, and checks who hears what: the visitor a calm sentence, and the
log the whole story, with the same reference code in both.
"""

import logging

import pytest
from api.dependencies import get_database, get_place_list
from api.failures import catch_failures
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from main import app

# Something a visitor should never read.
SECRET = 'password authentication failed for user "postgres"'


@pytest.fixture
def broken_server():
    """A server whose storage breaks as soon as a route asks for it."""

    def break_down():
        """Fails the way a database does."""
        raise RuntimeError(SECRET)

    app.dependency_overrides |= {get_database: break_down, get_place_list: break_down}
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_the_visitor_reads_a_calm_sentence_and_the_log_gets_the_cause(broken_server, caplog):
    """The reference code is the only thing that both of them have."""
    response = broken_server.get("/api/v1/search")
    reference = response.json()["request_id"]
    assert response.status_code == 500
    assert response.json() == {
        "code": "INTERNAL_SERVER_ERROR",
        "message": "Something went wrong on our side. Try again in a few minutes.",
        "request_id": reference,
        "retryable": False,
        "details": None,
    }
    assert response.headers["X-Request-ID"] == reference
    assert SECRET not in response.text
    [line] = caplog.records
    assert line.getMessage() == f"Reference {reference}: search failed"
    assert SECRET in caplog.text and "Traceback" in caplog.text


def test_every_failure_gets_a_code_of_its_own(broken_server):
    """Two visitors with the same code would lead us to the wrong line."""
    codes = {broken_server.get("/api/v1/search").json()["request_id"] for _ in range(20)}
    assert len(codes) == 20


def test_a_tracking_code_stays_out_of_the_log(broken_server, caplog):
    """Anyone with a tracking code can open the request, so it is as good as a key."""
    assert broken_server.get("/api/v1/repair-requests/ABCD2345").status_code == 500
    assert ": get_repair_request failed" in caplog.text
    assert "ABCD2345" not in caplog.text


def test_a_no_on_purpose_is_not_a_failure(client, caplog):
    """An unknown tracking code happens every day. In the log it would hide the real problems."""
    with caplog.at_level(logging.INFO, logger="failures"):
        assert client.get("/api/v1/repair-requests/ABCD2345").status_code == 404
    assert not [line for line in caplog.records if line.name == "failures"]


def test_a_request_that_already_has_a_number_keeps_it():
    """Another part of the server may number the requests. Two numbers for one request would only
    confuse people.
    """
    numbered = FastAPI()
    numbered.middleware("http")(catch_failures)

    @numbered.middleware("http")
    async def give_number(request: Request, call_next):
        """Numbers the request before anything else happens."""
        request.state.request_id = "given-before"
        return await call_next(request)

    @numbered.get("/")
    def fail():
        """Always breaks."""
        raise RuntimeError(SECRET)

    assert TestClient(numbered).get("/").json()["request_id"] == "given-before"
