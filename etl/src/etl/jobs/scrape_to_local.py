"""Job that scrapes each data source and writes the results to the local data store.

For each query of a source, the job runs the pipeline of querier,
normalizer, snapshot write, and service claim write.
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
    """Run every Google Places and OpenStreetMap query through the pipeline.

    The data directory is the `ETL_DATA_DIR` environment variable, or `data`
    under the current working directory when the variable is unset. Each query
    runs the steps below in order.

    Returns:
        None. The job prints `scrape-to-local finished` at the end.
    """
    # Step 1: open the store that every query writes to.
    data_dir = Path(os.environ.get("ETL_DATA_DIR", "data"))
    store = LocalDataStore(data_dir)

    for query_args in GOOGLE_PLACES_QUERY_ARGS:
        # Step 2: fetch the raw Google Places locations of this query.
        querier = GooglePlacesQuerier(**query_args["querier"])
        raw_locations = querier.fetch()

        # Step 3: map the raw payloads of step 2 to NormalizedLocations.
        normalizer = GooglePlacesNormalizer()
        normalized_locations = normalizer.normalize(raw_locations)

        # Step 4: merge the locations of step 3 into the Google Places snapshot.
        store.write_source_snapshot(DataSource.GOOGLE_PLACES, normalized_locations)

        # Step 5: claim the services of this query for the locations of step 3.
        service_claims = build_service_claims(normalized_locations, query_args["services"])
        store.write_service_claims(service_claims)

    # The OpenStreetMap queries repeat steps 2 to 5 against the Overpass API.
    for query_args in OPENSTREETMAP_QUERY_ARGS:
        querier = OpenStreetMapQuerier(**query_args["querier"])
        raw_locations = querier.fetch()

        normalizer = OpenStreetMapNormalizer()
        normalized_locations = normalizer.normalize(raw_locations)

        store.write_source_snapshot(DataSource.OPENSTREETMAP, normalized_locations)

        service_claims = build_service_claims(normalized_locations, query_args["services"])
        store.write_service_claims(service_claims)

    print("scrape-to-local finished")


if __name__ == "__main__":
    main()
