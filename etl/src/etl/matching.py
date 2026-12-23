"""Finds out whether two records are about the same place.

It works a bit like recognizing someone at a party. The same phone number settles it right
away. The same address is almost as good. With only a similar name, they had better be
standing close together.
"""

import math
from enum import Enum

import phonenumbers
from cleanco import basename
from contracts.domain import NormalizedLocation
from rapidfuzz import fuzz
from scourgify.normalize import normalize_addr_str

# Two records that are farther apart than this many meters are never the same place.
MAX_MATCH_DISTANCE_M = 150  # meters
# How alike two names have to be, from 0 to 100. The words may come in another order.
NAME_SIMILARITY_THRESHOLD = 90  # token_set_ratio, 0-100
# How alike two streets have to be, from 0 to 100.
STREET_SIMILARITY_THRESHOLD = 90  # token_set_ratio, 0-100


class MatchTier(Enum):
    """How we recognized a place, from the surest sign to the weakest. The first sign that
    fits decides.
    """

    PHONE = 1
    ADDRESS = 2
    NAME = 3


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Measures the distance in meters between two spots, in a straight line across the
    curved Earth.
    """
    R = 6371000  # Earth radius in meters
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(delta_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

    return R * c


def normalize_phones(raw_phone: str | None) -> set[str]:
    """Rewrites phone numbers in one standard form, such as +16176283618, so that they can
    be compared.

    One field can hold several numbers with a semicolon in between. Anything that is not a
    real phone number is left out.
    """
    if not raw_phone:
        return set()

    parts = [p.strip() for p in raw_phone.split(";")]
    valid = set()

    for part in parts:
        try:
            num = phonenumbers.parse(part, "US")
            if phonenumbers.is_valid_number(num):
                e164 = phonenumbers.format_number(
                    num, phonenumbers.PhoneNumberFormat.E164
                )
                valid.add(e164)
        except phonenumbers.NumberParseException:
            # This is not a phone number, so go on with the next one.
            pass

    return valid


def normalize_street(raw_street: str | None) -> tuple[str, str | None] | None:
    """Rewrites a street in the short form of the US Postal Service, and takes the unit off
    the end. "119 Braintree Street Ste 405" becomes "119 BRAINTREE ST" and "405".

    The unit is kept apart because it matters. Two shops in one building have the same
    street and different units, and should not become one. A street nobody can make sense of
    gives nothing.
    """
    if not raw_street:
        return None

    try:
        normalized = normalize_addr_str(raw_street)
        # The first line is the street, and the second one is the unit.
        line1 = normalized.get("address_line_1")
        if not line1:
            return None
        line2 = normalized.get("address_line_2")

        # Keep only the number of the unit.
        unit_id = extract_unit_identifier(line2) if line2 else None

        return (line1, unit_id)
    except Exception:
        # Nobody can make sense of this address.
        return None


def extract_unit_identifier(unit_str: str) -> str:
    """Keeps only the number or letter of a unit, so "APT 15", "UNIT 15", and "#15" are all "15"."""
    cleaned = unit_str.upper()
    # Take off the word in front, such as "Suite".
    for keyword in [
        "APT",
        "APARTMENT",
        "UNIT",
        "STE",
        "SUITE",
        "RM",
        "ROOM",
        "FL",
        "FLOOR",
        "BLDG",
        "BUILDING",
        "#",
    ]:
        cleaned = cleaned.replace(keyword, "")
    # Tidy up the spaces that are left.
    return " ".join(cleaned.split())


def names_are_similar(name1: str, name2: str) -> bool:
    """Says whether two names could belong to the same business.

    Endings such as "Inc" and "LLC" do not count, and neither do extra words. "Goodwill" and
    "Goodwill Store & Donation Center" are alike. An empty name is like nothing at all.
    """
    # An empty name says nothing.
    if not name1 or not name1.strip() or not name2 or not name2.strip():
        return False

    # Take off "Inc", "LLC", and the like.
    clean1 = basename(name1)
    clean2 = basename(name2)

    # Compare word by word, in any order.
    score = fuzz.token_set_ratio(clean1.lower(), clean2.lower())

    return score >= NAME_SIMILARITY_THRESHOLD


def _are_street_suffixes_compatible(tokens1: list[str], tokens2: list[str]) -> bool:
    """Checks the last word of two streets. Commonwealth Avenue and Commonwealth Street
    sound alike, and are not the same place.

    Directions are allowed to move around. "100 N Main St" and "100 Main St N" are the same
    street.
    """
    if not tokens1 or not tokens2:
        return True

    DIRECTIONALS = {"N", "S", "E", "W", "NE", "NW", "SE", "SW"}

    suffix1 = tokens1[-1]
    suffix2 = tokens2[-1]

    # The last words are the same.
    if suffix1 == suffix2:
        return True

    # They differ. Now find out whether that matters.

    # Two directions that are not the same, such as north and south.
    if suffix1 in DIRECTIONALS and suffix2 in DIRECTIONALS:
        return False  # Different directionals = different streets

    # Only one of them ends in a direction, as in "100 N MAIN ST" and "100 MAIN ST N".
    if suffix1 in DIRECTIONALS or suffix2 in DIRECTIONALS:
        # The same words in another order are the same street.
        if set(tokens1) != set(tokens2):
            return False  # Different token sets = different streets
        return True  # Same tokens, different positions - allow match

    # Two kinds of streets, such as an avenue and a road.
    return False  # Different street types = different streets


def evaluate_pair(
    loc1: NormalizedLocation, loc2: NormalizedLocation
) -> MatchTier | None:
    """Compares two records that are close together, and says how we recognized them, or
    that we did not.

    1. The same phone number.
    2. The same house number on the same street. If both name a unit, it has to be the same
       one.
    3. A similar name.

    Two addresses that clearly differ end the search. A similar name can then not bring them
    back together, because a chain often has two shops near each other.
    """
    # The phone number comes first.
    phones1 = normalize_phones(loc1.contact.phone)
    phones2 = normalize_phones(loc2.contact.phone)

    # One number in common is enough.
    if phones1 and phones2 and phones1 & phones2:
        return MatchTier.PHONE

    # Then the address.
    result1 = normalize_street(loc1.address.street)
    result2 = normalize_street(loc2.address.street)

    if result1 and result2:
        street1, unit_id1 = result1
        street2, unit_id2 = result2

        # The house number is the first word with a digit in it.
        tokens1 = street1.split()
        tokens2 = street2.split()

        num1 = next((t for t in tokens1 if any(c.isdigit() for c in t)), None)
        num2 = next((t for t in tokens2 if any(c.isdigit() for c in t)), None)

        # Both have a house number, so they have to be the same.
        if num1 and num2:
            if num1 != num2:
                return None  # Different house numbers = different locations

            # The kind of street has to fit, or Commonwealth Avenue would match Commonwealth
            # Street.
            if not _are_street_suffixes_compatible(tokens1, tokens2):
                return None  # Incompatible street types or directionals

            # The names of the streets may differ a little, as in "UNION PK ST" and "UNION
            # PARK ST".
            street_score = fuzz.token_set_ratio(street1, street2)
            if street_score < STREET_SIMILARITY_THRESHOLD:
                return None  # Same house number but street names don't match

            # Two different units are two different businesses, even in one building.
            if unit_id1 and unit_id2 and unit_id1 != unit_id2:
                # Not the same door.
                return None
            else:
                # The same door, or one of them did not mention it.
                return MatchTier.ADDRESS

    # The name comes last.
    if names_are_similar(loc1.name, loc2.name):
        return MatchTier.NAME

    return None
