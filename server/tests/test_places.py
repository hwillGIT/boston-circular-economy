"""Checks how places get into the database, and that a failed load never empties the site."""

import os
import subprocess
import sys
from pathlib import Path

import config
import pytest
from contracts.domain import (
    Activity,
    Address,
    Availability,
    Contact,
    DataSource,
    ItemCategory,
    Location,
    LocationProvenance,
    Service,
)
from data_store import LocalDataStore
from fastapi.testclient import TestClient
from main import app
from places.actions import NotLoaded, load_places

# The script a person runs to load places.
SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "load_places.py"


def places(*names, run="first", source=DataSource.OPENSTREETMAP, **changes):
    """Makes a list of places the way the data jobs write it. Each run gives every place a
    new number, just like the real thing.
    """
    locations = [
        Location(
            **{
                "id": f"{run}-{name}",
                "name": name,
                "lat": 42.3,
                "lon": -71.1,
                "address": Address(street="1 Test St", postcode="02124"),
                "contact": Contact(phone="617-555-0100"),
                "services": [
                    Service(activity=Activity.REPAIR_PAID, item_category=ItemCategory.SHOES)
                ],
                "availability": Availability(opening_hours="Mo-Fr 09:00-17:00"),
                **changes,
            }
        )
        for name in names
    ]
    provenance = [
        LocationProvenance(location_id=location.id, source_to_id={source: f"node/{location.name}"})
        for location in locations
    ]
    return locations, provenance


def test_a_place_comes_back_as_it_was_loaded(database):
    """Nothing about a place gets lost in the database."""
    locations, provenance = places("Cobbler")
    load_places(database, locations, provenance)
    assert database.places.list_all() == locations


def test_a_later_load_updates_places_and_keeps_their_ids(database):
    """The data jobs give out new numbers every time. Our links must keep working anyway."""
    load_places(database, *places("a", "b"))
    changed = places("a", "b", "c", run="second", services=[
        Service(activity=Activity.RESALE_BUY, item_category=ItemCategory.BOOKS)
    ])
    report = load_places(database, *changed)
    assert (report.added, report.updated, report.no_longer_listed) == (1, 2, 0)
    found = database.places.list_all()
    assert [place.id for place in found] == ["first-a", "first-b", "second-c"]
    assert found[0].services == changed[0][0].services


def test_a_missing_place_is_not_listed_and_gets_its_id_back_on_return(database):
    """A shop closes for the winter and is back in spring. The old link then works again."""
    load_places(database, *places(*"abcde"))
    report = load_places(database, *places(*"abcd", run="second"))
    assert report.no_longer_listed == 1
    assert [place.name for place in database.places.list_all()] == list("abcd")
    report = load_places(database, *places(*"abcde", run="third"))
    assert (report.added, report.updated) == (0, 5)
    assert database.places.list_all()[-1].id == "first-e"


def test_a_sudden_drop_is_refused(database):
    """Two of five places are gone. That smells like a failed run, so a person has to confirm it."""
    load_places(database, *places(*"abcde"))
    with pytest.raises(NotLoaded, match="The file has 3 places, and the site lists 5"):
        load_places(database, *places(*"abc", run="second"))
    assert len(database.places.list_all()) == 5
    load_places(database, *places(*"abc", run="second"), allow_fewer=True)
    assert len(database.places.list_all()) == 3


@pytest.mark.parametrize("sources", [
    {DataSource.GOOGLE_PLACES: "ChIJ"},
    {DataSource.OPENSTREETMAP: "node/b", DataSource.GOOGLE_PLACES: "ChIJ"},
    {},
])
def test_only_openstreetmap_places_are_stored(database, sources):
    """We may not store anything from Google, not even half a record."""
    locations, provenance = places("a", "b")
    provenance[1].source_to_id = sources
    with pytest.raises(NotLoaded, match="b is not from OpenStreetMap alone"):
        load_places(database, locations, provenance)
    assert database.places.list_all() == []


def test_the_file_is_uploaded_and_search_reads_the_database(tmp_path, database_url, monkeypatch):
    """The whole way, from the files through the script to the search page."""
    monkeypatch.setattr(config, "DATABASE_URL", database_url)
    client = TestClient(app)
    assert client.get("/api/v1/search").status_code == 503

    files = LocalDataStore(tmp_path)
    locations, provenance = places("Cobbler", "Tailor")
    files.write_output_locations(locations)
    files.write_location_provenance(provenance)

    def run_script():
        """Runs the script the way a person would."""
        return subprocess.run(
            [sys.executable, SCRIPT],
            env={**os.environ, "DATABASE_URL": database_url, "ETL_DATA_DIR": str(tmp_path)},
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()

    assert run_script() == "Added 2 places, updated 0, and stopped listing 0."
    assert run_script() == "Added 0 places, updated 2, and stopped listing 0."
    results = client.get("/api/v1/search").json()["results"]
    assert [place["name"] for place in results] == ["Cobbler", "Tailor"]
    assert results[0]["services"] == [{"activity": "repair_paid", "item_category": "shoes"}]


def test_without_a_database_search_still_reads_the_files(tmp_path, monkeypatch):
    """A new volunteer can see places without installing a database."""
    monkeypatch.setattr(config, "DATABASE_URL", None)
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)
    client = TestClient(app)
    assert client.get("/api/v1/search").status_code == 503
    LocalDataStore(tmp_path).write_output_locations(places("Cobbler")[0])
    assert client.get("/api/v1/search").json()["results"][0]["name"] == "Cobbler"
