"""Decides which places the site lists, and lists them.

Think of loading places as a librarian who replaces the catalog. New places are added, known
ones are updated, and the ones that are gone leave the shelf. Each keeps its number, so old
links still work.
"""

from dataclasses import dataclass

from contracts.domain import DataSource, Location, LocationProvenance

from places.storage import PlaceList, PlaceStorage

# The only source we may keep. Google's terms do not allow storing details about its places.
SOURCE = DataSource.OPENSTREETMAP

# OpenStreetMap sometimes answers with half of the data when it is busy. If a file has less
# than this share of the places we list now, something went wrong, and we do not believe
# that all those places closed.
SMALLEST_SHARE = 0.8


class NoPlacesYet(Exception):
    """Nobody has loaded any places yet."""

    def __init__(self) -> None:
        """Says it in a sentence."""
        super().__init__("Location data is not available yet.")


class NotLoaded(Exception):
    """The file was refused. The database is exactly as it was before."""


@dataclass
class LoadReport:
    """What changed, for the person who started the load."""

    # Places we did not know before.
    added: int
    # Places we knew already.
    updated: int
    # Places that are not in the file anymore. They stay in the database, hidden, because
    # old repair requests point to them.
    no_longer_listed: int


def load_places(
    storage: PlaceStorage,
    locations: list[Location],
    provenance: list[LocationProvenance],
    *,
    allow_fewer: bool = False,
) -> LoadReport:
    """Makes the site list exactly these places. The first load and every later one use
    this.

    A place we know keeps its number, so links and clinic keys keep working. A place that is
    missing from the file is no longer listed. Everything is saved together. If something
    goes wrong halfway, visitors never see half a list.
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
    """Gives every place the site lists, or raises NoPlacesYet before the first load."""
    found = places.list_all()
    if not found:
        raise NoPlacesYet
    return found


def _source_ids(locations: list[Location], provenance: list[LocationProvenance]) -> list[str]:
    """Finds the OpenStreetMap number of each place, in the same order. A place from any
    other source stops the whole load, because we may not keep it.
    """
    sources = {entry.location_id: entry.source_to_id for entry in provenance}
    for location in locations:
        if set(sources.get(location.id, {})) != {SOURCE}:
            raise NotLoaded(f"{location.name} is not from OpenStreetMap alone. Nothing was loaded.")
    return [sources[location.id][SOURCE] for location in locations]
