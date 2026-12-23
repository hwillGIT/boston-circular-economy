from repairs.models import Clinic

from persistence.connection import Connection


class ClinicRepository:
    def __init__(self, connection: Connection) -> None:
        self._connection = connection

    def save(self, clinic: Clinic, key_hash: str) -> None:
        """Adds a clinic, or gives an existing one a new name and key."""
        self._connection.execute(
            """
            INSERT INTO clinics (location_id, name, key_hash) VALUES (%s, %s, %s)
            ON CONFLICT (location_id) DO UPDATE SET name = EXCLUDED.name, key_hash = EXCLUDED.key_hash
            """,
            (clinic.location_id, clinic.name, key_hash),
        )

    def list_all(self) -> list[Clinic]:
        rows = self._connection.execute("SELECT location_id, name FROM clinics ORDER BY name")
        return [Clinic(**row) for row in rows]

    def exists(self, location_id: str) -> bool:
        return self._find("location_id", location_id) is not None

    def find_by_key_hash(self, key_hash: str) -> Clinic | None:
        return self._find("key_hash", key_hash)

    def _find(self, column: str, value: str) -> Clinic | None:
        row = self._connection.execute(
            f"SELECT location_id, name FROM clinics WHERE {column} = %s", (value,)
        ).fetchone()
        return Clinic(**row) if row else None
