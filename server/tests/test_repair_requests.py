"""Follows repair requests through the whole server, the way a visitor and a clinic would.
It also checks what happens when two people act in the same second.
"""

from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import config
import pytest
from fastapi.testclient import TestClient
from main import app
from persistence.database import open_database
from repairs.actions import change_repair_stage, register_clinic, submit_repair_request
from repairs.models import RepairRequestInput, StageChangeInput
from repairs.stages import ChangedBy, Stage, StageChangeRefused

# A request for a winter coat. The person is made up.
REQUEST = {
    "clinic_id": "roslindale",
    "zipcode": "02124",
    "item": "Winter coat",
    "problem": "The zipper sticks",
    "waiver_accepted": True,
    "name": "Eleanor Test",
    "email": "eleanor@example.com",
    "phone": "617-555-0100",
}


def submit(client, **changes):
    """Sends a request, the way the form does."""
    response = client.post("/api/v1/repair-requests", json={**REQUEST, **changes})
    assert response.status_code == 201, response.text
    return response.json()


def move(client, clinic, code, stage, **details):
    """Moves a request along, the way a volunteer does."""
    return client.post(
        f"/api/v1/clinic/repair-requests/{code}/stage", json={"stage": stage, **details}, headers=clinic
    )


def tomorrow():
    """The same time tomorrow, for making an appointment."""
    return (datetime.now(UTC) + timedelta(days=1)).isoformat()


def test_a_request_goes_from_submitted_to_fixed(client, clinic):
    """The good story, from the first message to the repaired coat."""
    code = submit(client)["tracking_code"]
    assert len(code) == 8

    for stage, details in [
        ("triaged", {}),
        ("scheduled", {"appointment_at": tomorrow(), "note": "Bring the zipper pull."}),
        ("in_repair", {}),
        ("resolved_fixed", {"weight_lb": 3}),
    ]:
        assert move(client, clinic, code, stage, **details).status_code == 204

    status = client.get(f"/api/v1/repair-requests/{code}").json()
    assert [change["stage"] for change in status["history"]] == [
        "submitted", "triaged", "scheduled", "in_repair", "resolved_fixed",
    ]
    assert status["history"][2]["note"] == "Bring the zipper pull."
    assert status["can_cancel"] is False


def test_the_tracking_code_never_shows_contact_details(client, clinic):
    """A code can be left on a bus. Whoever finds it learns about a coat, and nothing about
    its owner.
    """
    code = submit(client)["tracking_code"]
    text = client.get(f"/api/v1/repair-requests/{code.lower()[:4]}-{code[4:]}").text
    assert "Winter coat" in text
    for private in ("Eleanor", "eleanor@example.com", "617-555-0100", "02124", "zipper"):
        assert private not in text


def test_contact_details_are_deleted_when_the_request_is_finished(client, clinic, connection):
    """The clinic sees the name while it needs it, and no longer than that."""
    code = submit(client)["tracking_code"]
    listed = client.get("/api/v1/clinic/repair-requests", headers=clinic).json()[0]
    assert (listed["name"], listed["next_stages"]) == ("Eleanor Test", ["triaged", "abandoned"])

    assert client.post(f"/api/v1/repair-requests/{code}/cancel").json()["stage"] == "abandoned"

    listed = client.get("/api/v1/clinic/repair-requests", headers=clinic).json()[0]
    assert (listed["name"], listed["email"], listed["phone"]) == (None, None, None)
    assert connection.execute("SELECT count(*) FROM repair_request_contacts").fetchone()["count"] == 0


def test_old_contact_details_are_deleted_even_if_the_request_never_finished(client, clinic, connection):
    """Some requests are forgotten. After 180 days the name goes anyway."""
    submit(client)
    connection.execute("UPDATE repair_request_contacts SET created_at = now() - interval '181 days'")
    submit(client, name="Marcus Test")
    names = [row["name"] for row in connection.execute("SELECT name FROM repair_request_contacts")]
    assert names == ["Marcus Test"]


def test_a_refused_change_saves_nothing(client, clinic):
    """A request cannot jump from "sent" to "repaired". After the refusal, everything is as
    it was.
    """
    code = submit(client)["tracking_code"]
    before = client.get(f"/api/v1/repair-requests/{code}").json()
    response = move(client, clinic, code, "resolved_fixed")
    assert response.status_code == 422
    assert "now submitted, so it cannot move to resolved fixed" in response.json()["message"]
    assert client.get(f"/api/v1/repair-requests/{code}").json() == before


def test_a_resident_cannot_cancel_once_the_clinic_has_the_item(client, clinic):
    """The coat is on the table already, so the visitor has to call."""
    code = submit(client)["tracking_code"]
    move(client, clinic, code, "triaged")
    move(client, clinic, code, "scheduled", appointment_at=tomorrow())
    move(client, clinic, code, "in_repair")
    response = client.post(f"/api/v1/repair-requests/{code}/cancel")
    assert response.status_code == 422
    assert "Call the clinic" in response.json()["message"]


def test_two_volunteers_cannot_both_make_the_same_change(client, clinic, database, database_url):
    """Both press the button in the same second. One of them wins, and the other reads that
    it is done.
    """
    code = submit(client)["tracking_code"]
    triage = StageChangeInput(stage=Stage.TRIAGED)

    def second_volunteer():
        """Presses the button from another computer."""
        with open_database(database_url) as second:
            change_repair_stage(second, code, triage, ChangedBy.CLINIC)

    with ThreadPoolExecutor() as volunteers:
        with database.transaction():
            change_repair_stage(database, code, triage, ChangedBy.CLINIC)
            result = volunteers.submit(second_volunteer)
            # The second change reaches the database before the first one is saved.
            with pytest.raises(TimeoutError):
                result.result(timeout=0.5)
        with pytest.raises(StageChangeRefused):
            result.result(timeout=5)

    assert len(client.get(f"/api/v1/repair-requests/{code}").json()["history"]) == 2


def test_a_request_sent_twice_is_saved_once(client, clinic):
    """The connection dropped and the visitor pressed "Send" again."""
    same = str(uuid4())
    first = submit(client, submission_id=same)
    assert submit(client, submission_id=same) == first
    assert len(first["history"]) == 1
    assert submit(client)["tracking_code"] != first["tracking_code"]
    assert len(client.get("/api/v1/clinic/repair-requests", headers=clinic).json()) == 2


def test_a_double_tap_is_saved_once(client, clinic, database, database_url):
    """Two taps arrive at the very same moment."""
    request = RepairRequestInput(**REQUEST)

    def second_tap():
        """Sends the same request over a line of its own."""
        with open_database(database_url) as second:
            return submit_repair_request(second, request)

    with ThreadPoolExecutor() as taps:
        with database.transaction():
            first = submit_repair_request(database, request)
            result = taps.submit(second_tap)
            # The second tap arrives before the first one is saved.
            with pytest.raises(TimeoutError):
                result.result(timeout=0.5)
        assert result.result(timeout=5).tracking_code == first.tracking_code


def test_a_clinic_reaches_its_own_requests_only(client, clinic, database):
    """For another clinic, this request does not exist."""
    other = {"Authorization": f"Bearer {register_clinic(database, 'dorchester', 'Dorchester Clinic')}"}
    code = submit(client)["tracking_code"]
    assert client.get("/api/v1/clinic/repair-requests", headers=other).json() == []
    assert move(client, other, code, "triaged").status_code == 404


def test_a_new_key_replaces_the_old_one(client, clinic, database):
    """A lost key has to stop working."""
    register_clinic(database, "roslindale", "Roslindale Fix-It Clinic")
    assert client.get("/api/v1/clinic/repair-requests", headers=clinic).status_code == 401


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer wrong"}, {"Authorization": "Bearer "}])
def test_the_clinic_routes_need_a_key(client, clinic, headers):
    """No key, a wrong key, and an empty key all stay outside."""
    assert client.get("/api/v1/clinic/repair-requests", headers=headers).status_code == 401
    code = submit(client)["tracking_code"]
    assert move(client, headers, code, "triaged").status_code == 401


def test_only_listed_clinics_receive_requests(client, clinic):
    """A tailor who never signed up should not get requests."""
    assert client.get("/api/v1/clinics").json() == [
        {"location_id": "roslindale", "name": "Roslindale Fix-It Clinic"}
    ]
    response = client.post("/api/v1/repair-requests", json={**REQUEST, "clinic_id": "a-tailor"})
    assert response.status_code == 404


@pytest.mark.parametrize("wrong", [
    {"waiver_accepted": False}, {"email": "not an address"}, {"zipcode": "90210"}, {"item": "   "},
])
def test_an_incomplete_request_is_rejected(client, clinic, wrong):
    """No agreement, a bad email address, a ZIP code in California, and an item made of spaces."""
    assert client.post("/api/v1/repair-requests", json={**REQUEST, **wrong}).status_code == 422


@pytest.mark.parametrize("url", [None, "postgresql://localhost:1/nothing"])
def test_without_a_database_the_routes_answer_503(monkeypatch, url):
    """Visitors read "not available yet" instead of an error page."""
    monkeypatch.setattr(config, "DATABASE_URL", url)
    assert TestClient(app).get("/api/v1/clinics").status_code == 503
