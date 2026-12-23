from collections.abc import Iterable

from contracts.domain import Address, Availability, Contact, DataSource, Location, Service

from persistence.connection import Connection

COLUMNS = (
    "id", "name", "lat", "lon", "street", "city", "state", "postcode", "phone", "email", "website",
    "social", "opening_hours", "is_persistent", "last_verified",
)


class PlaceRepository:
    def __init__(self, connection: Connection) -> None:
        self._connection = connection

    def list_all(self) -> list[Location]:
        """Gives every listed place with its services, in name order."""
        rows = self._connection.execute(
            """
            SELECT places.*, COALESCE(services.list, '[]') AS services
            FROM places
            LEFT JOIN LATERAL (
                SELECT json_agg(json_build_object('activity', activity, 'item_category', item_category)
                                ORDER BY activity, item_category) AS list
                FROM place_services WHERE place_id = places.id
            ) services ON true
            WHERE listed
            ORDER BY name, id
            """
        )
        return [_to_location(row) for row in rows]

    def lock(self) -> None:
        """Makes a second load wait until this transaction ends."""
        self._connection.execute("LOCK TABLE places IN SHARE ROW EXCLUSIVE MODE")

    def listed_ids(self) -> set[str]:
        return {row["id"] for row in self._connection.execute("SELECT id FROM places WHERE listed")}

    def ids_by_source(self, source: DataSource) -> dict[str, str]:
        """Maps each record id of a data source to the place it became, listed or not."""
        rows = self._connection.execute(
            "SELECT data_source_id, place_id FROM place_sources WHERE data_source = %s", (source.value,)
        )
        return {row["data_source_id"]: row["place_id"] for row in rows}

    def replace_list(
        self, locations: Iterable[Location], source: DataSource, source_ids: dict[str, str]
    ) -> None:
        """Lists exactly these places. `source_ids` maps each place id to its record in `source`."""
        locations = list(locations)
        with self._connection.cursor() as cursor:
            cursor.execute("UPDATE places SET listed = false")
            cursor.executemany(
                f"""
                INSERT INTO places ({", ".join(COLUMNS)}, listed)
                VALUES ({", ".join(f"%({column})s" for column in COLUMNS)}, true)
                ON CONFLICT (id) DO UPDATE
                SET {", ".join(f"{column} = EXCLUDED.{column}" for column in COLUMNS[1:])}, listed = true
                """,
                [_to_row(location) for location in locations],
            )
            cursor.executemany(
                "INSERT INTO place_sources (data_source, data_source_id, place_id) VALUES (%s, %s, %s)"
                " ON CONFLICT DO NOTHING",
                [(source.value, source_ids[location.id], location.id) for location in locations],
            )
            cursor.execute(
                "DELETE FROM place_services WHERE place_id = ANY(%s)",
                ([location.id for location in locations],),
            )
            cursor.executemany(
                "INSERT INTO place_services (place_id, activity, item_category) VALUES (%s, %s, %s)"
                " ON CONFLICT DO NOTHING",
                [
                    (location.id, service.activity.value, service.item_category.value)
                    for location in locations
                    for service in location.services
                ],
            )


def _to_row(location: Location) -> dict:
    return {
        **location.address.model_dump(),
        **location.contact.model_dump(),
        **location.availability.model_dump(),
        **location.model_dump(include={"id", "name", "lat", "lon", "last_verified"}),
    }


def _to_location(row: dict) -> Location:
    return Location(
        **{key: row[key] for key in ("id", "name", "lat", "lon", "last_verified")},
        address=Address(**{key: row[key] for key in Address.model_fields}),
        contact=Contact(**{key: row[key] for key in Contact.model_fields}),
        availability=Availability(**{key: row[key] for key in Availability.model_fields}),
        services=[Service(**service) for service in row["services"]],
    )
