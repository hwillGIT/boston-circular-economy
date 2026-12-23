from uuid import uuid4

import pytest
from contracts.domain import Address, Availability, Contact, DataSource, Location
from personas.rules import MINIMUM_VISITS

MENDER = {
    "goal": "repair",
    "item_categories": ["clothing"],
    "priority": "money",
    "travel_mode": "transit",
    "willing_miles": 3,
}


def save(client, visit_id=None, **visit):
    visit_id = visit_id or str(uuid4())
    response = client.post("/api/v1/persona-visits", json={"visit_id": visit_id, **visit})
    assert response.status_code == 204, response.text
    return visit_id


def totals(client):
    return client.get("/api/v1/persona-visits/totals").json()


def count(connection, table):
    return connection.execute(f"SELECT count(*) AS rows FROM {table}").fetchone()["rows"]


@pytest.fixture
def place(database):
    location = Location(
        id="tailor", name="Tailor", lat=42.3, lon=-71.1, address=Address(), services=[],
        availability=Availability(), contact=Contact(),
    )
    database.places.replace_list([location], DataSource.OPENSTREETMAP, {"tailor": "node/1"})
    return location.id


def test_visitors_who_answer_alike_share_a_persona(client, connection):
    save(client, persona=MENDER)
    save(client, persona={**MENDER, "item_categories": ["clothing", "clothing"]})
    save(client, persona={**MENDER, "priority": "time"})
    assert count(connection, "personas") == 2
    assert count(connection, "persona_visits") == 3


def test_a_visit_without_answers_counts_and_has_no_persona(client, connection):
    save(client)
    save(client, persona={})
    assert count(connection, "personas") == 0
    assert totals(client)["total"]["visits"] == 2


def test_saving_a_visit_again_does_not_count_it_twice(client, place):
    did = [{"kind": "search", "times": 2}, {"kind": "call", "place_id": place, "times": 1}]
    visit = save(client, persona=MENDER, engagements=did)
    save(client, visit, persona=MENDER, engagements=did)
    # A slow request can arrive after a newer one. It takes nothing away.
    save(client, visit, engagements=[{"kind": "search", "times": 1}])
    assert totals(client)["total"] == {
        "visits": 1, "searches": 2, "places_opened": 0, "contacts": 1, "outcomes_reported": 0,
    }


def test_a_visitor_can_change_an_answer(client):
    for _ in range(MINIMUM_VISITS):
        visit = save(client, persona=MENDER, zipcode="02124")
        save(client, visit, persona={**MENDER, "priority": "time"})
        save(client, visit)  # sent without answers, so the earlier ones stay
    found = totals(client)
    assert [(row["persona"]["priority"], row["visits"]) for row in found["personas"]] == [
        ("time", MINIMUM_VISITS)
    ]
    assert found["areas"][0]["zipcode"] == "02124"


def test_a_place_that_is_not_listed_is_left_out(client, connection, place):
    save(client, engagements=[
        {"kind": "place_opened", "place_id": "gone", "times": 1},
        {"kind": "place_opened", "place_id": place, "times": 1},
    ])
    assert count(connection, "persona_engagements") == 1


def test_an_outcome_counts_for_the_persona_that_reported_it(client):
    for number in range(MINIMUM_VISITS):
        visit = save(client, persona=MENDER)
        if number == 0:
            report = {"visit_id": visit, "zipcode": "02124", "outcome": "repaired"}
            assert client.post("/api/v1/visit-outcomes", json=report).status_code == 204
    assert totals(client)["personas"][0]["outcomes_reported"] == 1


def test_a_second_answer_about_the_same_place_replaces_the_first(client, place):
    visit = save(client)
    for place_id, outcome in [(place, "unresolved"), (place, "repaired"), ("elsewhere", "donated")]:
        report = {"visit_id": visit, "place_id": place_id, "zipcode": "02124", "outcome": outcome}
        assert client.post("/api/v1/visit-outcomes", json=report).status_code == 204
    total = client.get("/api/v1/impact").json()["total"]
    assert (total["items_repaired"], total["items_donated"], total["visits_unresolved"]) == (1, 1, 0)


def test_every_choice_is_kept_in_order_including_a_change_of_mind(client, connection):
    choices = [
        {"question": "goal", "answer": "repair"},
        {"question": "item_categories", "answer": "clothing,shoes"},
        {"question": "goal", "answer": "reuse"},
    ]
    visit = save(client, choices=choices[:2])
    save(client, visit, choices=choices)
    # A slow request can arrive after a newer one. It takes nothing away.
    save(client, visit, choices=choices[:1])
    saved = connection.execute("SELECT question, answer FROM persona_choices ORDER BY position")
    assert saved.fetchall() == choices


def test_the_totals_show_where_visitors_change_their_mind_and_where_they_leave(client):
    goal, reuse = {"question": "goal", "answer": "repair"}, {"question": "goal", "answer": "reuse"}
    priority = {"question": "priority", "answer": "time"}
    save(client, choices=[goal])
    save(client, choices=[goal, reuse, priority])
    save(client, choices=[goal, priority], engagements=[{"kind": "search", "times": 1}])
    assert totals(client)["questions"] == [
        {"question": "goal", "answered": 3, "changed": 1, "left_after": 1},
        {"question": "priority", "answered": 2, "changed": 0, "left_after": 1},
    ]


def test_an_outcome_is_kept_when_its_visit_was_never_saved(client):
    report = {"visit_id": str(uuid4()), "zipcode": "02124", "outcome": "repaired"}
    assert client.post("/api/v1/visit-outcomes", json=report).status_code == 204
    assert client.get("/api/v1/impact").json()["total"]["items_repaired"] == 1


def test_a_small_group_counts_in_the_total_only(client):
    for _ in range(MINIMUM_VISITS - 1):
        save(client, persona=MENDER, zipcode="02124")
    found = totals(client)
    assert (found["personas"], found["personas_not_shown"]) == ([], 1)
    assert (found["areas"], found["areas_not_shown"]) == ([], 1)
    assert found["total"]["visits"] == MINIMUM_VISITS - 1


def test_no_visits_yet(client):
    assert totals(client)["total"]["visits"] == 0


def test_a_visit_cannot_name_a_person_or_a_repair_request(connection):
    columns = connection.execute(
        "SELECT table_name, column_name FROM information_schema.columns"
        " WHERE table_schema = current_schema() AND table_name LIKE 'persona%'"
    )
    saved = {(row["table_name"], row["column_name"]) for row in columns}
    assert {column for table, column in saved if table != "personas"} == {
        "id", "persona_id", "zipcode", "visited_on", "visit_id", "kind", "place_id", "times", "position",
        "question", "answer",
    }


@pytest.mark.parametrize("wrong", [
    {"visit_id": "1"},
    {"visit_id": str(uuid4()), "zipcode": "10001"},
    {"visit_id": str(uuid4()), "persona": {"goal": "win"}},
    {"visit_id": str(uuid4()), "persona": {"item_categories": ["my red coat"]}},
    {"visit_id": str(uuid4()), "choices": [{"question": "priority", "answer": "my name is Eleanor"}]},
    {"visit_id": str(uuid4()), "choices": [{"question": "name", "answer": "Eleanor"}]},
    {"visit_id": str(uuid4()), "engagements": [{"kind": "search", "times": 0}]},
])
def test_a_wrong_visit_is_rejected(client, wrong):
    assert client.post("/api/v1/persona-visits", json=wrong).status_code == 422
