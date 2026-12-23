"""The first data job. It asks every source all of our questions, and writes down the
answers.

    uv run scrape-to-local
"""

import os
from pathlib import Path

from contracts.domain import DataSource
from data_store import LocalDataStore

from etl.service_claims import build_service_claims
from etl.sources.google_places.normalizer import GooglePlacesNormalizer
from etl.sources.google_places.querier import GooglePlacesQuerier
from etl.sources.google_places.queries import GOOGLE_PLACES_QUERY_ARGS
from etl.sources.openstreetmap.normalizer import OpenStreetMapNormalizer
from etl.sources.openstreetmap.querier import OpenStreetMapQuerier
from etl.sources.openstreetmap.queries import OPENSTREETMAP_QUERY_ARGS


def main() -> None:
    """Runs the job from start to finish.

    Each question goes through the same steps: ask it, rewrite the answers in our own words,
    save the places, and save what they offer.
    """
    # The files go to the folder in ETL_DATA_DIR, or to "data" right here.
    data_dir = Path(os.environ.get("ETL_DATA_DIR", "data"))
    store = LocalDataStore(data_dir)

    for query_args in GOOGLE_PLACES_QUERY_ARGS:
        # Ask Google.
        querier = GooglePlacesQuerier(**query_args["querier"])
        raw_locations = querier.fetch()

        # Rewrite the answers in our own words.
        normalizer = GooglePlacesNormalizer()
        normalized_locations = normalizer.normalize(raw_locations)

        # Save the places.
        store.write_source_snapshot(DataSource.GOOGLE_PLACES, normalized_locations)

        # Save what they offer.
        service_claims = build_service_claims(normalized_locations, query_args["services"])
        store.write_service_claims(service_claims)

    for query_args in OPENSTREETMAP_QUERY_ARGS:
        # Ask OpenStreetMap.
        querier = OpenStreetMapQuerier(**query_args["querier"])
        raw_locations = querier.fetch()

        # Rewrite the answers in our own words.
        normalizer = OpenStreetMapNormalizer()
        normalized_locations = normalizer.normalize(raw_locations)

        # Save the places.
        store.write_source_snapshot(DataSource.OPENSTREETMAP, normalized_locations)

        # Save what they offer.
        service_claims = build_service_claims(normalized_locations, query_args["services"])
        store.write_service_claims(service_claims)

    print("scrape-to-local finished")


if __name__ == "__main__":
    main()
