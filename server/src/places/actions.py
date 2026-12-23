"""Decides which places the site lists, and lists them."""

from dataclasses import dataclass

from contracts.domain import DataSource, Location, LocationProvenance

from places.storage import PlaceList, PlaceStorage

# The only source the site may store. Google's terms do not allow keeping its place details.
SOURCE = DataSource.OPENSTREETMAP

# OpenStreetMap can answer with part of the data when it is busy. A file with this much less in it than
# the site lists now is treated as a failed run, not as places that closed.
SMALLEST_SHARE = 0.8


class NoPlacesYet(Exception):
    pass


class NotLoaded(Exception):
    """The file was refused, and the database is unchanged."""


@dataclass
class LoadReport:
    added: int
    updated: int
    no_longer_listed: int


def load_places(
    storage: PlaceStorage,
    locations: list[Location],
    provenance: list[LocationProvenance],
    *,
    allow_fewer: bool = False,
) -> LoadReport:
    """Makes the site list exactly these places. Used for the first load and for every later one.

    A place already in the database keeps its id, so links and clinic keys keep working. A place that
    is missing from `locations` is no longer listed.
    """
    source_ids = _source_ids(locations, provenance)
    with storage.transaction():
        storage.places.lock()
        listed = storage.places.listed_ids()
        if not allow_fewer and len(locations) < len(listed) * SMALLEST_SHARE:
            raise NotLoaded(
                f"The file has {len(locations)} places, and the site lists {len(listed)}. "
                "Run the pipeline again, or pass --allow-fewer if the drop is real."
            )
        known = storage.places.ids_by_source(SOURCE)
        places = [
            location.model_copy(update={"id": known.get(source_id, location.id)})
            for location, source_id in zip(locations, source_ids, strict=True)
        ]
        ids = [place.id for place in places]
        storage.places.replace_list(places, SOURCE, dict(zip(ids, source_ids, strict=True)))

    added = len(set(ids) - set(known.values()))
    return LoadReport(
        added=added, updated=len(ids) - added, no_longer_listed=len(listed - set(ids))
    )


def list_places(places: PlaceList) -> list[Location]:
    """Gives every place the site lists. Raises NoPlacesYet before the first load."""
    found = places.list_all()
    if not found:
        raise NoPlacesYet
    return found


def _source_ids(locations: list[Location], provenance: list[LocationProvenance]) -> list[str]:
    """Gives the OpenStreetMap id of each place, in order. Refuses places from any other source."""
    sources = {entry.location_id: entry.source_to_id for entry in provenance}
    for location in locations:
        if set(sources.get(location.id, {})) != {SOURCE}:
            raise NotLoaded(f"{location.name} is not from OpenStreetMap alone. Nothing was loaded.")
    return [sources[location.id][SOURCE] for location in locations]
