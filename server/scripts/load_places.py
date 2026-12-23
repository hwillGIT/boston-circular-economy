"""Puts the places that the data jobs found into the database.

Run it once to fill a new database, and again after each run of the data jobs. If far fewer
places come in than before, it stops and says so, because the source was probably busy.

From server/:

    ETL_DATA_DIR=../etl/data uv run python scripts/load_places.py
"""

import argparse
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from config import DATA_DIR
from data_store import LocalDataStore
from persistence.database import open_database
from places.actions import NotLoaded, load_places

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Load places from the ETL files into the database.")
    parser.add_argument(
        "--allow-fewer", action="store_true", help="load even if many places disappeared"
    )
    arguments = parser.parse_args()

    files = LocalDataStore(DATA_DIR)
    try:
        locations = files.read_output_locations()
    except FileNotFoundError as missing:
        raise SystemExit(f"There is no {missing}. Run the ETL jobs first, or set ETL_DATA_DIR.")
    with open_database(os.environ["DATABASE_URL"]) as database:
        try:
            report = load_places(
                database,
                locations,
                files.read_location_provenance(),
                allow_fewer=arguments.allow_fewer,
            )
        except NotLoaded as reason:
            raise SystemExit(str(reason))
    print(
        f"Added {report.added} places, updated {report.updated}, "
        f"and stopped listing {report.no_longer_listed}."
    )
