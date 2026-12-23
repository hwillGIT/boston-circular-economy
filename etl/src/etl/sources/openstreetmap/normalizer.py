"""Translates records from OpenStreetMap into ours.

Anyone can edit OpenStreetMap, which makes it rich and a little messy. The same fact can be
written in two ways, and many facts are missing. This file expects that.
"""

from typing import Any

from contracts.domain import Address, Availability, Contact, NormalizedLocation

from etl.base.normalizer import BaseNormalizer
from etl.dtos import RawLocation


def _clean(value: str | None) -> str | None:
    """Trims the spaces off a value. A value with nothing left in it counts as missing."""
    if value is None:
        return None
    value = value.strip()
    return value or None


def _coordinates(payload: dict[str, Any]) -> tuple[float, float] | None:
    """Finds the spot of a place, or nothing when it has none. A small shop is a single
    point. A building is an outline, and OpenStreetMap gives us its middle.
    """
    center = payload.get("center", {})
    lat = payload.get("lat", center.get("lat"))
    lon = payload.get("lon", center.get("lon"))
    if lat is None or lon is None:
        return None
    return lat, lon


def _address(tags: dict[str, str]) -> Address:
    """Puts the address together. The house number and the unit go into the street, as in
    "12 Main Street Suite 4". Parts we do not know stay empty.
    """
    street = _clean(tags.get("addr:street"))
    housenumber = _clean(tags.get("addr:housenumber"))
    unit = _clean(tags.get("addr:unit"))
    if street and housenumber:
        street = f"{housenumber} {street}"
    # TODO(#139): units are written many ways in OSM (4, Suite 101, 2nd Floor,
    # 1;2;3, North Station), and some make the street unreadable to matching.
    # Format the unit properly instead of adding it as written.
    if street and unit:
        street = f"{street} {unit}"
    return Address(
        street=street,
        city=_clean(tags.get("addr:city")),
        state=_clean(tags.get("addr:state")),
        postcode=_clean(tags.get("addr:postcode")),
    )


def _contact(tags: dict[str, str]) -> Contact:
    """Finds the phone number and the website. OpenStreetMap has two labels for each, and
    we look at both.
    """
    return Contact(
        phone=_clean(tags.get("phone")) or _clean(tags.get("contact:phone")),
        website=_clean(tags.get("website")) or _clean(tags.get("contact:website")),
    )


def _availability(tags: dict[str, str]) -> Availability:
    """Takes over the opening hours just as they are written, such as "Mo-Fr 09:00-17:00"."""
    return Availability(opening_hours=_clean(tags.get("opening_hours")))


class OpenStreetMapNormalizer(BaseNormalizer):
    """The translator for OpenStreetMap."""

    def normalize(self, raw_locations: list[RawLocation]) -> list[NormalizedLocation]:
        """Translates every record, and leaves out places without a name or a spot on the
        map. Nobody could find those.
        """
        locations = (self._normalize_raw_location(raw) for raw in raw_locations)
        return [location for location in locations if location is not None]

    def _normalize_raw_location(
        self, raw_location: RawLocation
    ) -> NormalizedLocation | None:
        """Translates one record. The services stay empty, because they come from the
        question and not from the record.
        """
        tags = raw_location.payload.get("tags", {})

        name = _clean(tags.get("name"))
        coordinates = _coordinates(raw_location.payload)
        if name is None or coordinates is None:
            return None
        lat, lon = coordinates

        return NormalizedLocation(
            data_source_id=raw_location.data_source_id,
            data_source=raw_location.data_source,
            name=name,
            lat=lat,
            lon=lon,
            address=_address(tags),
            contact=_contact(tags),
            services=[],
            availability=_availability(tags),
        )
