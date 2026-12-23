"""Makes places for the tests to work with."""

from datetime import datetime, timezone

import pytest
from contracts.domain import (
    Activity,
    Address,
    Availability,
    Contact,
    DataSource,
    ItemCategory,
    NormalizedLocation,
    Service,
)

from etl.dtos import RawLocation


@pytest.fixture
def make_location():
    """Gives a test a machine that makes places. Every place is different: its name, spot,
    and phone number. That way two of them only match when a test wants them to.
    """
    counter = {"count": 0}

    def _make(**overrides) -> NormalizedLocation:
        """Makes one place. Say what should be different, and the rest is filled in."""
        counter["count"] += 1
        n = counter["count"]

        # Generate unique defaults for matching-critical fields
        # Spread locations across Boston area to avoid distance-based matches
        defaults = dict(
            data_source_id=f"test-{n:03d}",
            data_source=DataSource.GOOGLE_PLACES,
            name=f"Test Business {n}",
            lat=42.35 + (n * 0.01),  # Spread north-south
            lon=-71.05 - (n * 0.01),  # Spread east-west
            address=Address(
                street=f"{n} Test St", city="Boston", state="MA", postcode="02114"
            ),
            contact=Contact(phone=f"617-555-{n:04d}", website="https://example.com"),
            services=[
                Service(
                    activity=Activity.REPAIR_FREE,
                    item_category=ItemCategory.ELECTRONICS,
                )
            ],
            availability=Availability(opening_hours="Sa 10:00-14:00"),
        )
        defaults.update(overrides)
        return NormalizedLocation(**defaults)

    return _make


@pytest.fixture
def make_raw_osm_location():
    """Gives a test a machine that makes records the way OpenStreetMap sends them.

    Pass `tags` to choose the labels, or `payload` to write the whole record yourself.
    """
    counter = {"count": 0}

    def _make(tags: dict | None = None, **overrides) -> RawLocation:
        """Makes one record."""
        counter["count"] += 1
        n = counter["count"]

        payload = overrides.pop("payload", None) or {
            "type": "node",
            "id": n,
            "lat": 42.35 + (n * 0.01),
            "lon": -71.05 - (n * 0.01),
            "tags": tags if tags is not None else {"name": f"Test Business {n}"},
        }

        defaults = dict(
            data_source=DataSource.OPENSTREETMAP,
            data_source_id=f"{payload['type']}/{payload['id']}",
            fetched_at=datetime(2026, 1, 1, tzinfo=timezone.utc),
            payload=payload,
        )
        defaults.update(overrides)
        return RawLocation(**defaults)

    return _make
