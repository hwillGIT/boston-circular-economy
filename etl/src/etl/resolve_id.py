"""Makes sure a place keeps its number.

Every run of the data jobs builds the list from nothing, and gives out new numbers. If we
left it at that, every link to a place would break each time.
"""

from contracts.domain import Location, LocationProvenance


def resolve_location_ids(
    merged_location: list[Location],
    merged_location_provenance: list[LocationProvenance],
    previous_location_provenance: list[LocationProvenance],
) -> tuple[list[Location], list[LocationProvenance]]:
    """Gives a place its old number back when it was made from exactly the same records as
    last time. Otherwise it keeps the new one.
    """

    # This is the first run, so there are no old numbers.
    if not previous_location_provenance:
        return merged_location, merged_location_provenance

    for location, location_provenance in zip(
        merged_location, merged_location_provenance
    ):
        for previous_lp in previous_location_provenance:
            # Made from the same records as last time, so it is the same place.
            if location_provenance.source_to_id == previous_lp.source_to_id:
                location.id = previous_lp.location_id
                location_provenance.location_id = previous_lp.location_id
                break

    return merged_location, merged_location_provenance
