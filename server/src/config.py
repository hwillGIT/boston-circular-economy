import os
from pathlib import Path

DATA_DIR = Path(os.environ.get("ETL_DATA_DIR", "data"))

# PostgreSQL address, e.g. postgresql://localhost/circular. Without it, search reads the ETL files in
# DATA_DIR, and everything else answers 503.
DATABASE_URL = os.environ.get("DATABASE_URL")
