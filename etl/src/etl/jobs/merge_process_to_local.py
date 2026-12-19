"""Job that merges the stored source snapshots into the final output locations.

The job reads the snapshots that scrape_to_local wrote. It writes the output
Locations and their LocationProvenance rows to the local data store.
"""

import os
from pathlib import Path

from contracts.domain import DataSource
from data_store import LocalDataStore

from etl.merge_processor import MergeProcessor
from etl.resolve_id import resolve_location_ids


def main() -> None:
    """Merge the source snapshots into output Locations and write them to the store.

    The data directory is the `ETL_DATA_DIR` environment variable, or `data`
    under the current working directory when the variable is unset.

    Returns:
        None. The job prints `merge-process-to-local finished` at the end.

    Raises:
        FileNotFoundError: The Google Places or the OpenStreetMap snapshot file is missing.
    """
    # Step 1: open the store and read the snapshot of each source.
    data_dir = Path(os.environ.get("ETL_DATA_DIR", "data"))
    store = LocalDataStore(data_dir)
    locations_by_source = {
        DataSource.GOOGLE_PLACES: store.read_source_snapshot(DataSource.GOOGLE_PLACES),
        DataSource.OPENSTREETMAP: store.read_source_snapshot(DataSource.OPENSTREETMAP),
    }

    # Step 2: match locations across sources and merge each match into one
    # Location with its provenance row.
    merged_locations, merged_locations_provenance = MergeProcessor().process(locations_by_source)

    # Step 3: reuse the Location.id of a stored provenance row with the same
    # source ids. The id stays stable across runs.
    merged_locations, merged_locations_provenance = resolve_location_ids(
        merged_locations, 
        merged_locations_provenance,
        previous_location_provenance=store.read_location_provenance())

    # Step 4: write the provenance rows and the output Locations of steps 2 and 3.
    store.write_location_provenance(merged_locations_provenance)
    store.write_output_locations(merged_locations)

    print("merge-process-to-local finished")


if __name__ == "__main__":
    main()
