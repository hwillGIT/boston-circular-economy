"""Write the seed database of the image from a staged dev.db.

    python3 -I prototype-seed.py <folder that holds dev.db> <output file>

SQLite keeps recent rows in dev.db-wal, the write-ahead log, until a
checkpoint. The output is one file that holds the rows of dev.db and of
dev.db-wal. The input files stay unchanged.

Exit 0: the output is written, and a line states its count of listings.
A seed with accounts or sessions also writes <output file>.warning.
Exit 1: dev.db is damaged or holds no listings, and a line names the fix.
"""

import shutil
import sqlite3
import sys
import tempfile
from pathlib import Path


def stop(*lines):
    print(*lines, sep="\n", file=sys.stderr)
    sys.exit(1)


def count(db, table):
    """Return the rows in `table`, or None when the table is absent."""
    found = db.execute(
        "select 1 from sqlite_master where type = 'table' and name = ?", (table,)
    ).fetchone()
    return db.execute(f'select count(*) from "{table}"').fetchone()[0] if found else None


def main(source, output):
    with tempfile.TemporaryDirectory() as work:
        # SQLite writes to a database that it opens, so it opens a copy.
        for name in ("dev.db", "dev.db-wal"):
            path = Path(source, name)
            if path.is_file():
                shutil.copyfile(path, Path(work, name))
        try:
            db = sqlite3.connect(Path(work, "dev.db"))
            if db.execute("pragma integrity_check").fetchone()[0] != "ok":
                raise sqlite3.DatabaseError("the integrity check fails")
            listings = count(db, "locations")
            if not listings:
                stop(
                    "The seed dev.db holds no listings.",
                    "Fix: copy dev.db and dev.db-wal from the prototype together,",
                    "while the prototype is stopped. Then build again.",
                )
            accounts = count(db, "users") or 0
            sessions = count(db, "sessions") or 0
            Path(output).parent.mkdir(parents=True, exist_ok=True)
            # VACUUM INTO writes one file that holds live rows only.
            db.execute("vacuum into ?", (str(output),))
            db.close()
        except sqlite3.DatabaseError as error:
            stop(
                f"The seed dev.db cannot be read: {error}.",
                "Fix: stop the prototype, copy dev.db and dev.db-wal again,",
                "and build again.",
            )
    print(f"Seed listings: {listings}")
    if accounts or sessions:
        warning = (
            f"Warning: the seed holds {accounts} accounts and {sessions} sessions.\n"
            "Keep this image on this computer. Do not publish or share it.\n"
        )
        # The build log can hide this line, so the image keeps a copy.
        Path(f"{output}.warning").write_text(warning)
        print(warning, end="")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
