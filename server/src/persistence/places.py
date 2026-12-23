"""Saves places in the database, and reads them back."""

from collections.abc import Iterable

from contracts.domain import Address, Availability, Contact, DataSource, Location, Service

from persistence.connection import Connection

# The columns of the `places` table that come from the data jobs.
COLUMNS = (
    "id", "name", "lat", "lon", "street", "city", "state", "postcode", "phone", "email", "website",
    "social", "opening_hours", "is_persistent", "last_verified",
)


class PlaceReader:
    """The drawer where places are kept, open for looking."""

    def __init__(self, connection: Connection) -> None:
        """Shares the connection with the other drawers."""
        self._connection = connection

    def list_all(self) -> list[Location]:
        """Gives every listed place with everything it does, in name order.

        The services come along in the same question. Asking once for each place would mean
        hundreds of questions.
        """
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


class PlaceRepository(PlaceReader):
    """The same drawer, open for saving. Only a transaction gives you one."""

    def lock(self) -> None:
        """Makes a second load wait until this one is done. People can still search in the
        meantime.
        """
        self._connection.execute("LOCK TABLE places IN SHARE ROW EXCLUSIVE MODE")

    def listed_ids(self) -> set[str]:
        """Gives the numbers of the places on the site now."""
        return {row["id"] for row in self._connection.execute("SELECT id FROM places WHERE listed")}

    def ids_by_source(self, source: DataSource) -> dict[str, str]:
        """Says which of our places belongs to each record of a source. Places that are
        hidden now are included, so one that comes back gets its old number.
        """
        rows = self._connection.execute(
            "SELECT data_source_id, place_id FROM place_sources WHERE data_source = %s", (source.value,)
        )
        return {row["data_source_id"]: row["place_id"] for row in rows}

    def replace_list(
        self, locations: Iterable[Location], source: DataSource, source_ids: dict[str, str]
    ) -> None:
        """Lists exactly these places from now on. `source_ids` says which record of the
        source each one came from.

        First every place is hidden, and then the ones in the file are shown again. All of
        it happens in one go, so nobody ever sees an empty list.
        """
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
    """Flattens a place into one row of the table."""
    return {
        **location.address.model_dump(),
        **location.contact.model_dump(),
        **location.availability.model_dump(),
        **location.model_dump(include={"id", "name", "lat", "lon", "last_verified"}),
    }


def _to_location(row: dict) -> Location:
    """Builds a place back up from a row."""
    return Location(
        **{key: row[key] for key in ("id", "name", "lat", "lon", "last_verified")},
        address=Address(**{key: row[key] for key in Address.model_fields}),
        contact=Contact(**{key: row[key] for key in Contact.model_fields}),
        availability=Availability(**{key: row[key] for key in Availability.model_fields}),
        services=[Service(**service) for service in row["services"]],
    )
