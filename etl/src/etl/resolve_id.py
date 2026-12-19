"""Stable location ids across ETL runs.

Each merge run assigns new ids to the merged locations. The provenance of a
location is its map from data source to `data_source_id`. The same map
identifies the same business in a later run, so the stored id replaces the new
one.
"""

from contracts.domain import Location, LocationProvenance


def resolve_location_ids(
    merged_location: list[Location],
    merged_location_provenance: list[LocationProvenance],
    previous_location_provenance: list[LocationProvenance],
) -> tuple[list[Location], list[LocationProvenance]]:
    """Give each merged location the id that its provenance had in a previous run.

    A merged location and its provenance row are paired by list position.
    A previous row matches when its `source_to_id` equals the incoming one.
    The first matching row supplies the id.

    Args:
        merged_location: The merged Locations of this run. A matched location
            changes in place.
        merged_location_provenance: The provenance rows of this run, one per
            location at the same position. A matched row changes in place.
        previous_location_provenance: The rows stored by earlier runs. An empty
            list leaves both inputs as they are.

    Returns:
        The two input lists, with `Location.id` and `LocationProvenance.location_id`
        set to the previous `location_id` for each matched pair. Pairing follows
        the shorter list when the lengths differ.

    Example:
        >>> from contracts.domain import (
        ...     Address, Availability, Contact, DataSource, Location, LocationProvenance)
        >>> ids = {DataSource.OPENSTREETMAP: "node/1"}
        >>> location = Location(id="new", name="A", lat=1, lon=2, address=Address(),
        ...     contact=Contact(), services=[], availability=Availability())
        >>> row = LocationProvenance(location_id="new", source_to_id=ids)
        >>> previous = LocationProvenance(location_id="old", source_to_id=ids)
        >>> locations, rows = resolve_location_ids([location], [row], [previous])
        >>> locations[0].id, rows[0].location_id
        ('old', 'old')
    """

    # Step 1: without previous rows, every incoming id stays.
    if not previous_location_provenance:
        return merged_location, merged_location_provenance

    # Step 2: take each incoming pair in order and look for a previous row with
    # the same sources and ids.
    for location, location_provenance in zip(
        merged_location, merged_location_provenance
    ):
        for previous_lp in previous_location_provenance:
            # Step 3: a match writes the previous id to the location and to its
            # provenance row. The search ends, so the first match wins.
            if location_provenance.source_to_id == previous_lp.source_to_id:
                location.id = previous_lp.location_id
                location_provenance.location_id = previous_lp.location_id
                break

    # Step 4: hand back the same lists, now carrying the resolved ids.
    return merged_location, merged_location_provenance
