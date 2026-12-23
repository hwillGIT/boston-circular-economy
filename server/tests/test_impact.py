"""Checks how neighborhoods earn points, and that a small number never gives anyone away."""

import pytest
from impact import rules
from test_repair_requests import move, submit, tomorrow


def report(client, zipcode, outcome, times=1, **details):
    """Sends the answer to "Did it work out?", one or more times."""
    for _ in range(times):
        response = client.post(
            "/api/v1/visit-outcomes", json={"zipcode": zipcode, "outcome": outcome, **details}
        )
        assert response.status_code == 204, response.text


def test_an_area_earns_points_credits_and_a_badge(client):
    """Repairs, gifts, and pounds all count. A visit that did not work out earns nothing
    and is still shown.
    """
    report(client, "02124", "repaired", 6, weight_lb=2.5)
    report(client, "02124", "donated", 4)
    report(client, "02124", "unresolved", 1)
    area = client.get("/api/v1/impact").json()["areas"][0]
    assert area == {
        "zipcode": "02124",
        "items_repaired": 6,
        "items_donated": 4,
        "visits_unresolved": 1,
        "points": 6 * rules.POINTS["repaired"] + 4 * rules.POINTS["donated"],
        "credits": 15,
        "badges": ["10 items"],
    }


def test_a_small_area_counts_in_the_city_total_only(client):
    """With one report too few, a ZIP code is not named. The city does not lose the repair."""
    report(client, "02124", "repaired", rules.MINIMUM_REPORTS)
    report(client, "02136", "repaired", rules.MINIMUM_REPORTS - 1)
    totals = client.get("/api/v1/impact").json()
    assert [area["zipcode"] for area in totals["areas"]] == ["02124"]
    assert totals["areas_not_shown"] == 1
    assert totals["total"]["items_repaired"] == 2 * rules.MINIMUM_REPORTS - 1


def test_a_finished_clinic_repair_counts_for_the_visitors_area(client, clinic):
    """A clinic in one neighborhood repairs things for people from another. The credit goes
    home with the item.
    """
    for finish in ("resolved_fixed", "resolved_unfixable"):
        code = submit(client, zipcode="02121")["tracking_code"]
        move(client, clinic, code, "triaged")
        move(client, clinic, code, "scheduled", appointment_at=tomorrow())
        move(client, clinic, code, "in_repair")
        move(client, clinic, code, finish, weight_lb=4)
    submit(client, zipcode="02121")
    total = client.get("/api/v1/impact").json()["total"]
    assert (total["items_repaired"], total["visits_unresolved"], total["credits"]) == (1, 1, 4)


def test_an_empty_city(client):
    """On the first day there is nothing to add up, and the page still has to work."""
    totals = client.get("/api/v1/impact").json()
    assert totals["areas"] == []
    assert totals["total"]["points"] == 0


def test_no_table_of_outcomes_can_name_a_person(connection):
    """Lists every column of the table. Adding one that could name a person makes this test fail."""
    columns = {
        row["column_name"]
        for row in connection.execute(
            "SELECT column_name FROM information_schema.columns"
            " WHERE table_schema = current_schema() AND table_name = 'visit_outcomes'"
        )
    }
    assert columns == {"id", "visit_id", "place_id", "zipcode", "outcome", "weight_lb", "reported_on"}


@pytest.mark.parametrize("wrong", [
    {"zipcode": "2124", "outcome": "repaired"},
    {"zipcode": "02124", "outcome": "won"},
    {"zipcode": "02124", "outcome": "repaired", "weight_lb": 0},
    {"zipcode": "02124", "outcome": "repaired", "weight_lb": 5000},
])
def test_a_wrong_report_is_rejected(client, wrong):
    """A ZIP code with four digits, an ending we do not know, and weights nobody can carry."""
    assert client.post("/api/v1/visit-outcomes", json=wrong).status_code == 422
