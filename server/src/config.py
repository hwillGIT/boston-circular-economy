"""Settings that the server reads from the environment when the module loads."""

import os
from pathlib import Path

# Root of the ETL data. The ETL jobs read the same ETL_DATA_DIR variable, so the
# API and the jobs share one directory. A relative default resolves against
# the working directory of the server process.
DATA_DIR = Path(os.environ.get("ETL_DATA_DIR", "data"))
