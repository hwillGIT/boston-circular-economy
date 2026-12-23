"""What the tests about OpenStreetMap have in common."""

import httpx
import pytest

from etl.sources.openstreetmap.querier import OpenStreetMapQuerier

from etl.sources.openstreetmap.querier import RETRYABLE, OverpassError


@pytest.fixture
def clothing_filters():
    """A few real questions about clothes."""
    return [
        '["shop"="tailor"]',
        '["craft"="tailor"]',
        '["shop"="second_hand"]',
        '["shop"="clothes"]["second_hand"="yes"]',
        '["shop"="charity"]',
        '["amenity"="recycling"]["recycling:clothes"="yes"]',
    ]


@pytest.fixture
def querier(clothing_filters):
    """A messenger that carries those questions."""
    return OpenStreetMapQuerier(tag_filters=clothing_filters)


@pytest.fixture(scope="session")
def fetch_or_skip():
    """Asks the real OpenStreetMap, and skips the test when it is too busy to answer.

    A busy service says nothing about our code. A mistake in our question is another matter,
    and still fails the test.
    """

    def _fetch(querier):
        """Asks the question, or skips the test."""
        try:
            return querier.fetch()
        except OverpassError as e:
            if e.status_code in RETRYABLE:
                pytest.skip(f"Overpass unavailable after retries: {e}")
            raise
        except (httpx.TimeoutException, httpx.ConnectError) as e:
            pytest.skip(f"Overpass unreachable: {e!r}")

    return _fetch