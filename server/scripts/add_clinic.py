"""Lets a place receive repair requests, and prints the key its volunteers use.

The key is shown this one time, so write it down. If it gets lost, run the command again for
a new one. The old key then stops working.

From server/:

    uv run python scripts/add_clinic.py LOCATION_ID "Clinic name"
"""

import argparse
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from persistence.database import open_database
from repairs.actions import register_clinic

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Let a place receive repair requests.")
    parser.add_argument("location_id", help="the place's id in GET /api/v1/search")
    parser.add_argument("name", help="the name visitors see")
    arguments = parser.parse_args()
    with open_database(os.environ["DATABASE_URL"]) as database:
        print("Clinic key:", register_clinic(database, arguments.location_id, arguments.name))
