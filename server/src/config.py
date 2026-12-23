"""The settings of the server. They come from outside, so the same code runs on a laptop
and on the real site.
"""

import os
from pathlib import Path

# The folder where the data jobs leave their files.
DATA_DIR = Path(os.environ.get("ETL_DATA_DIR", "data"))

# Where the PostgreSQL database lives, for example postgresql://localhost/circular. Without
# it, search still works from the files in DATA_DIR. Everything that has to be saved answers
# "not available yet" (503).
DATABASE_URL = os.environ.get("DATABASE_URL")
