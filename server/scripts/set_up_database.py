"""Create the tables in the database named by DATABASE_URL. Safe to run again.

From server/:
    uv run python scripts/set_up_database.py
"""

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from persistence.database import open_database

if __name__ == "__main__":
    with open_database(os.environ["DATABASE_URL"]) as database:
        database.create_tables()
    print("The tables are ready.")
