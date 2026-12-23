"""The second data job. It takes what every source told us, finds out which records are
about the same place, and writes the finished list.

Run it after `scrape_to_local`:

    uv run merge-process-to-local
"""

import os
from pathlib import Path

from contracts.domain import DataSource
from data_store import LocalDataStore

from etl.merge_processor import MergeProcessor
from etl.resolve_id import resolve_location_ids


def main() -> None:
    """Runs the job from start to finish.

    A place that was in the last list keeps its number. Links to it, and the repair requests
    that were sent there, go on working.
    """
    # The files go to the folder in ETL_DATA_DIR, or to "data" right here.
    data_dir = Path(os.environ.get("ETL_DATA_DIR", "data"))
    store = LocalDataStore(data_dir)
    locations_by_source = {
        DataSource.GOOGLE_PLACES: store.read_source_snapshot(DataSource.GOOGLE_PLACES),
        DataSource.OPENSTREETMAP: store.read_source_snapshot(DataSource.OPENSTREETMAP),
    }
    merged_locations, merged_locations_provenance = MergeProcessor().process(locations_by_source)

    # Give places their old number back, so that links keep working.
    merged_locations, merged_locations_provenance = resolve_location_ids(
        merged_locations, 
        merged_locations_provenance,
        previous_location_provenance=store.read_location_provenance())

    store.write_location_provenance(merged_locations_provenance)
    store.write_output_locations(merged_locations)

    print("merge-process-to-local finished")


if __name__ == "__main__":
    main()
