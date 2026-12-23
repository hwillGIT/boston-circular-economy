"""Saves clinics in the database, and finds them again."""

from repairs.models import Clinic

from persistence.connection import Connection


class ClinicReader:
    """The drawer where clinics are kept, open for looking."""

    def __init__(self, connection: Connection) -> None:
        """Shares the connection with the other drawers, so several of them can save
        something together.
        """
        self._connection = connection

    def list_all(self) -> list[Clinic]:
        """Gives every clinic, in name order."""
        rows = self._connection.execute("SELECT location_id, name FROM clinics ORDER BY name")
        return [Clinic(**row) for row in rows]

    def exists(self, location_id: str) -> bool:
        """Says whether this place is a clinic."""
        return self._find("location_id", location_id) is not None

    def find_by_key_hash(self, key_hash: str) -> Clinic | None:
        """Finds a clinic by the fingerprint of its key."""
        return self._find("key_hash", key_hash)

    def _find(self, column: str, value: str) -> Clinic | None:
        """Finds a clinic by one of its columns. The name of the column always comes from
        this file and never from a visitor.
        """
        row = self._connection.execute(
            f"SELECT location_id, name FROM clinics WHERE {column} = %s", (value,)
        ).fetchone()
        return Clinic(**row) if row else None


class ClinicRepository(ClinicReader):
    """The same drawer, open for saving. Only a transaction gives you one."""

    def save(self, clinic: Clinic, key_hash: str) -> None:
        """Adds a clinic, or gives a known one a new name and key."""
        self._connection.execute(
            """
            INSERT INTO clinics (location_id, name, key_hash) VALUES (%s, %s, %s)
            ON CONFLICT (location_id) DO UPDATE SET name = EXCLUDED.name, key_hash = EXCLUDED.key_hash
            """,
            (clinic.location_id, clinic.name, key_hash),
        )
