"""Writes down everything the server can do, in a file the website can read.

The website makes its types from that file. If the server changes and the website does not,
TypeScript complains right away. Most of the time you run this through `npm run gen:api` in
client/, which does both steps.

To run it alone, from server/:

    uv run python scripts/export_openapi.py [--output PATH]
"""

import argparse
import json
import sys
from pathlib import Path

# The server's folder.
SERVER_DIR = Path(__file__).resolve().parents[1]
# The folder of the whole project.
REPO_ROOT = SERVER_DIR.parent
# Where the website looks for the file.
DEFAULT_OUTPUT = REPO_ROOT / "client" / "src" / "api" / "openapi.json"

sys.path.insert(0, str(SERVER_DIR / "src"))

from main import app


def export_schema(output: Path) -> None:
    """Writes the description of the server to a file. The server does not have to be running."""
    output.write_text(json.dumps(app.openapi(), indent=2) + "\n")
    print(f"Wrote OpenAPI schema to {output}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Export the API's OpenAPI schema to a JSON file."
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT,
        help=f"where to write the schema (default: {DEFAULT_OUTPUT.relative_to(REPO_ROOT)})",
    )
    export_schema(parser.parse_args().output)
