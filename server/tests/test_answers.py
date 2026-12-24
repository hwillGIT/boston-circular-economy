"""Checks that every error answer has the same five parts, whoever says no: a rule of ours, FastAPI,
or a server that breaks. The team set this form in issue #51.
"""

import pytest
from api.answers import ERROR_CODES

# A form with nothing filled in, for a route that wants a reaction.
EMPTY_FORM = {"json": {"message": "I forgot the reaction, and I am ada@example.org"}}


@pytest.mark.parametrize(
    ("method", "address", "sent", "status", "code", "message", "retryable"),
    [
        # A field is missing. Sending it again helps after that is corrected.
        ("post", "/api/v1/feedback", EMPTY_FORM, 422, "INVALID_INPUT", "Request validation failed", True),
        # A part of the site that is not there yet.
        ("post", "/api/v1/feedback", {"json": {"reaction": "like"}}, 501, "SERVICE_UNAVAILABLE",
         "Feedback submission is not implemented yet.", False),
        # Nobody has loaded any places.
        ("get", "/api/v1/search", {}, 503, "LOCATION_DATA_UNAVAILABLE",
         "Location data is not available yet.", False),
        # A rule of ours, with a code of its own.
        ("get", "/api/v1/repair-requests/ABCD2345", {}, 404, "RES_005",
         "We do not have a request with this code.", False),
        # An address nobody knows. FastAPI says this by itself.
        ("get", "/api/v1/nowhere", {}, 404, "UNKNOWN_ERROR", "Not Found", False),
    ],
)
def test_every_no_has_the_same_five_parts(client, method, address, sent, status, code, message, retryable):
    """The website and other programs can read every answer the same way."""
    response = getattr(client, method)(address, **sent)
    number = response.headers["X-Request-ID"]
    assert response.status_code == status
    assert response.json() == {
        "code": code, "message": message, "request_id": number, "retryable": retryable, "details": None,
    }
    # What someone typed can hold a name or an email address, so it does not come back.
    assert "ada@example.org" not in response.text


def test_a_no_keeps_its_own_labels(client):
    """A browser needs this one to know which kind of key the clinic pages want."""
    response = client.get("/api/v1/clinic/repair-requests")
    assert response.status_code == 401
    assert response.headers["WWW-Authenticate"] == "Bearer"
    assert response.json()["request_id"] == response.headers["X-Request-ID"]


def test_a_good_answer_has_a_number_too(client):
    """Someone who reports a problem later can name the request, even when it seemed to work."""
    first, second = client.get("/api/v1/ping"), client.get("/api/v1/ping")
    assert first.json() == {"message": "pong"}
    assert first.headers["X-Request-ID"] != second.headers["X-Request-ID"]


def test_the_documentation_shows_the_form(client):
    """A program that is written after the documentation expects what the server really sends."""
    pages = client.get("/openapi.json").json()
    assert "HTTPValidationError" not in str(pages)
    for page in pages["paths"].values():
        for route in page.values():
            assert "ErrorResponse" in str(route["responses"]["422"]) and "ErrorResponse" in str(route["responses"]["500"])


def test_the_names_for_common_problems(client):
    """These four names come from the team. A program outside our site may rely on them."""
    assert ERROR_CODES == {
        422: "INVALID_INPUT",
        500: "INTERNAL_SERVER_ERROR",
        501: "SERVICE_UNAVAILABLE",
        503: "LOCATION_DATA_UNAVAILABLE",
    }
