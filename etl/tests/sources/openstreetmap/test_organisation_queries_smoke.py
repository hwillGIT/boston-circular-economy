"""Asks the real OpenStreetMap about each organization, to see whether our questions still
find them.

These tests need the internet, so they only run when you ask for them. They share a single
question, to go easy on a free service.

    uv run pytest tests/sources/openstreetmap/test_organisation_queries_smoke.py -v -m network -s
"""

import re

import pytest

from etl.sources.openstreetmap.querier import OpenStreetMapQuerier
from etl.sources.openstreetmap.org_queries import (
    DONATION_BIN_OPERATORS,
    HABITAT_RESTORE,
    THRIFT_CHAINS,
    Organization,
    organization_filters,
)

# Every organization we look for.
ORGANIZATIONS = THRIFT_CHAINS + HABITAT_RESTORE + DONATION_BIN_OPERATORS
# All the searches that come out of them.
ORGANIZATION_FILTERS = organization_filters(ORGANIZATIONS)


def _matches(org: Organization, tags: dict) -> bool:
    """Says whether a place on the map belongs to an organization."""
    if org.wikidata and tags.get("brand:wikidata") == org.wikidata:
        return True
    return any(re.search(org.pattern, tags.get(field, ""), re.I) for field in org.fields)


@pytest.fixture(scope="module")
def org_results(fetch_or_skip):
    """The answer from OpenStreetMap. All tests in this file share it."""
    # One Overpass call shared by every smoke test, to stay within rate limits.
    # If Overpass is down, every test in this module skips rather than fails.
    return fetch_or_skip(OpenStreetMapQuerier(tag_filters=ORGANIZATION_FILTERS))



@pytest.mark.network
@pytest.mark.parametrize("org", ORGANIZATIONS, ids=lambda o: o.key)
def test_smoke_each_organization_is_found(org, org_results):
    """Every organization has at least one place around Boston."""
    hits = [r for r in org_results if _matches(org, r.payload.get("tags", {}))]
    by_field = {
        field: sum(bool(re.search(org.pattern, r.payload["tags"].get(field, ""), re.I)) for r in hits)
        for field in org.fields
    }
    print(f"\n  {org.key}: {len(hits)} hits, by field {by_field}")
    assert hits, f"no OSM elements found for {org.key}"


@pytest.mark.network
def test_smoke_scope_excludes_unrelated_places(org_results):
    """No churches and no blood drives."""
    for raw in org_results:
        tags = raw.payload.get("tags", {})
        assert tags.get("amenity") != "place_of_worship", raw.data_source_id   # Salvation Army churches
        assert tags.get("healthcare") != "blood_donation", raw.data_source_id  # Red Cross blood drive
        assert tags.get("leisure") != "park", raw.data_source_id               # City of Cambridge parks


@pytest.mark.network
def test_smoke_every_result_matches_a_known_organization(org_results):
    """Nothing turned up that we did not ask for."""
    unmatched = [
        r.data_source_id for r in org_results
        if not any(_matches(org, r.payload.get("tags", {})) for org in ORGANIZATIONS)
    ]
    assert not unmatched, unmatched
