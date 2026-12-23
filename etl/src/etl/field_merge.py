"""Makes one place out of several records about it.

Imagine two friends describing the same shop. One knows the exact address, and the other
knows when it opens. This file listens to both and writes down the best of each.
"""

import uuid

from contracts.domain import (
    Address,
    Availability,
    Contact,
    DataSource,
    Location,
    LocationProvenance,
    Service,
)

from etl.dtos import MatchGroup

# Whom we believe first when both know something. Google comes first, and OpenStreetMap
# fills in the rest.
SOURCE_PRIORITY = [DataSource.GOOGLE_PLACES, DataSource.OPENSTREETMAP]


def merge_group(group: MatchGroup) -> tuple[Location, LocationProvenance]:
    """Turns a group of records into one place, and notes which records it came from.

    - The name, phone number, and website come from the first source that has them.
    - The spot on the map comes from one source. Half of each would point to somewhere in
      between.
    - The address comes from the source that knows most of it.
    - The services of all sources are added up.
    - The opening hours come from whoever has them.
    - The newest check counts.
    """
    uid = str(uuid.uuid4())
    if len(group) == 1:
        loc = next(iter(group.values()))
        return Location(
            id=uid,
            **loc.model_dump(exclude={"data_source", "data_source_id"}),
        ), LocationProvenance(
            location_id=uid,
            source_to_id={loc.data_source: loc.data_source_id})

    # The source we believe most comes first.
    locs = [group[src] for src in SOURCE_PRIORITY if src in group]

    # The first name we can find.
    name = next((loc.name for loc in locs if loc.name), "")

    # Both numbers from one source.
    coords_source = locs[0]
    lat = coords_source.lat
    lon = coords_source.lon

    # The address that has the most in it.
    address = _merge_address([loc.address for loc in locs])

    # Each way to reach the place on its own.
    contact = _merge_contact([loc.contact for loc in locs])

    # Everything they do, each thing once.
    services = _merge_services([loc.services for loc in locs])

    # Whoever knows the opening hours. OpenStreetMap often does.
    availability = _merge_availability([loc.availability for loc in locs])

    # The newest check.
    last_verified = _merge_last_verified([loc.last_verified for loc in locs])

    return Location(
        id=uid,
        name=name,
        lat=lat,
        lon=lon,
        address=address,
        contact=contact,
        services=services,
        availability=availability,
        last_verified=last_verified,
    ), LocationProvenance(
        location_id=uid,
        source_to_id={
            data_source: info.data_source_id for data_source, info in group.items()
        },
    )


def _merge_address(addresses: list[Address]) -> Address:
    """Picks the most complete address as a whole. The street of one with the ZIP code of
    another could be an address that does not exist.
    """

    def completeness(addr: Address) -> int:
        """Counts how many parts of an address are filled in."""
        return sum(
            1
            for field in [addr.street, addr.city, addr.state, addr.postcode]
            if field is not None
        )

    # The one with the most parts wins.
    return max(addresses, key=completeness)


def _merge_contact(contacts: list[Contact]) -> Contact:
    """Takes the first phone number, email address, website, and social page it can find,
    each on its own.
    """
    return Contact(
        phone=next((c.phone for c in contacts if c.phone), None),
        email=next((c.email for c in contacts if c.email), None),
        website=next((c.website for c in contacts if c.website), None),
        social=next((c.social for c in contacts if c.social), None),
    )


def _merge_services(service_lists: list[list[Service]]) -> list[Service]:
    """Adds up what all sources say a place does, each thing once. The result is sorted, so
    running the job twice gives the same file.
    """
    seen = set()
    merged = []

    for services in service_lists:
        for service in services:
            key = (service.activity, service.item_category)
            if key not in seen:
                seen.add(key)
                merged.append(service)

    # Always the same order, so two runs give the same file.
    merged.sort(key=lambda s: (s.activity.value, s.item_category.value))

    return merged


def _merge_availability(availabilities: list[Availability]) -> Availability:
    """Takes the first record that has opening hours."""
    # Is there anyone who knows the opening hours?
    with_hours = next((a for a in availabilities if a.opening_hours), None)
    if with_hours:
        return with_hours

    # Nobody does, so take the first.
    return availabilities[0]


def _merge_last_verified(dates: list[str | None]) -> str | None:
    """Takes the newest date. Dates are written like 2026-03-01, so the last one in the
    alphabet is also the newest.
    """
    valid_dates = [d for d in dates if d is not None]
    if not valid_dates:
        return None

    return max(valid_dates)
