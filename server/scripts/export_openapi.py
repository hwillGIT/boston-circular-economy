"""Write the OpenAPI schema of the server application to a JSON file.

`app.openapi()` builds the schema in process.
The client generates its TypeScript types from the default output file,
`client/src/api/openapi.json`.
"""

import argparse
import json
import sys
from pathlib import Path

# Step 1: derive the paths from the location of this script. DEFAULT_OUTPUT is
# the file that the client tracks in the repository.
SERVER_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = SERVER_DIR.parent
DEFAULT_OUTPUT = REPO_ROOT / "client" / "src" / "api" / "openapi.json"

# Step 2: put `server/src` first on the import path. The import of `main` in
# step 3 resolves there, which is why it follows this line.
sys.path.insert(0, str(SERVER_DIR / "src"))

# Step 3: import the application that step 4 serializes.
from main import app


def export_schema(output: Path) -> None:
    """Write the OpenAPI schema of `app` to `output` and report the path.

    The file holds the JSON schema with two-space indentation and one
    trailing newline. An existing file is overwritten.

    Args:
        output: The file to write.

    Raises:
        FileNotFoundError: The parent directory of `output` is missing.

    Example:
        >>> import json, tempfile
        >>> path = Path(tempfile.mkdtemp()) / "openapi.json"
        >>> export_schema(path)  # doctest: +ELLIPSIS
        Wrote OpenAPI schema to .../openapi.json
        >>> json.loads(path.read_text())["info"]["title"]
        'Boston Circular Economy API'
    """
    output.write_text(json.dumps(app.openapi(), indent=2) + "\n")
    print(f"Wrote OpenAPI schema to {output}")


# Step 4: parse `--output`, which defaults to DEFAULT_OUTPUT, then export.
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
