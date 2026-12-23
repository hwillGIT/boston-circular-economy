#!/usr/bin/env python3
"""An early experiment: takes one big answer from OpenStreetMap, and rewrites it as a list
of places. The real data jobs in etl/ do this work now.

It reads broad-search-00.json, writes sources.json, and needs nothing but Python.
"""

import json
import os

# The folder this file is in.
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
# The answer from OpenStreetMap.
INPUT_FILE = os.path.join(SCRIPT_DIR, "broad-search-00.json")
# The list we make from it.
OUTPUT_FILE = os.path.join(SCRIPT_DIR, "sources.json")

# ── Mapping tables ──────────────────────────────────────────────────────────

# What a kind of shop tells us about what you can do there.
ACTIVITY_MAP = {
    "charity": {"donate", "resell"},
    "second_hand": {"resell", "reuse"},
    "tailor": {"alter", "repair"},
    "repair": {"repair"},
    "tyres": {"repair"},
    "computer": set(),
    "musical_instrument": set(),
}

# What a kind of shop tells us about the items it handles.
MATERIAL_MAP = {
    "tailor": {"clothing"},
    "computer": {"electronics"},
    "tyres": {"tires"},
    "musical_instrument": {"musical_instruments"},
}

# Words in a name or description that give away what a shop handles.
MATERIAL_KEYWORDS = {
    "clothing": ["clothing", "clothes", "apparel", "fashion", "vintage", "consignment"],
    "electronics": ["electronics", "computer", "printer", "typewriter", "fax"],
    "furniture": ["furniture"],
    "appliances": ["appliance"],
    "art_supplies": ["art supply", "art supplies", "craft supply", "craft supplies"],
    "tires": ["tire", "tyre"],
    "musical_instruments": ["musical instrument", "guitar", "music"],
}


def infer_activities(tags: dict) -> list[str]:
    """Works out what you can do at a place, from its labels."""
    activities: set[str] = set()
    shop = tags.get("shop", "")

    # What the kind of shop tells us.
    activities.update(ACTIVITY_MAP.get(shop, set()))

    # The label "repair" can say yes, or name what is repaired, such as "pump;motor".
    repair_val = tags.get("repair", "")
    if repair_val and repair_val != "no":
        activities.add("repair")

    # The label for used goods.
    if tags.get("second_hand") in ("yes", "only"):
        activities.add("resell")
        activities.add("reuse")

    # The label for renting things out.
    if tags.get("rental") == "yes":
        activities.add("rent")

    return sorted(activities)


def infer_materials(tags: dict) -> list[str]:
    """Works out which items a place handles, from its kind and from the words in its name."""
    materials: set[str] = set()
    shop = tags.get("shop", "")

    # What the kind of shop tells us.
    materials.update(MATERIAL_MAP.get(shop, set()))

    # Look for telling words in the names and the description.
    text = " ".join(
        [
            tags.get("name", ""),
            tags.get("name:en", ""),
            tags.get("description", ""),
        ]
    ).lower()

    for category, keywords in MATERIAL_KEYWORDS.items():
        if any(kw in text for kw in keywords):
            materials.add(category)

    return sorted(materials)


def build_address(tags: dict) -> dict:
    """Puts the address together from its parts."""
    housenumber = tags.get("addr:housenumber")
    street_name = tags.get("addr:street")

    if housenumber and street_name:
        street = f"{housenumber} {street_name}"
    elif street_name:
        street = street_name
    elif housenumber:
        street = housenumber
    else:
        street = None

    return {
        "street": street,
        "city": tags.get("addr:city"),
        "state": tags.get("addr:state"),
        "postcode": tags.get("addr:postcode"),
    }


def build_contact(tags: dict) -> dict:
    """Finds the phone number, email address, website, and social pages."""
    phone = tags.get("phone") or tags.get("contact:phone")
    email = tags.get("email")
    website = tags.get("website") or tags.get("contact:website")

    social = {}
    fb = tags.get("contact:facebook")
    ig = tags.get("contact:instagram")
    if fb:
        social["facebook"] = fb
    if ig:
        social["instagram"] = ig

    return {
        "phone": phone,
        "email": email,
        "website": website,
        "social": social or None,
    }


def osm_to_source(element: dict) -> dict:
    """Rewrites one record from OpenStreetMap."""
    tags = element.get("tags", {})
    etype = element["type"]
    eid = element["id"]

    # A point has a spot of its own. For an outline we use the middle.
    if etype == "node":
        lat, lon = element["lat"], element["lon"]
    else:
        lat = element["center"]["lat"]
        lon = element["center"]["lon"]

    # When someone last checked it.
    last_verified = tags.get("check_date") or tags.get("check_date:opening_hours")

    return {
        "source_id": f"osm-{etype}-{eid}",
        "source_type": "organization",
        "name": tags.get("name"),
        "lat": lat,
        "lon": lon,
        "address": build_address(tags),
        "contact": build_contact(tags),
        "circular_activities": infer_activities(tags),
        "material_categories": infer_materials(tags),
        "availability": {
            "opening_hours": tags.get("opening_hours"),
            "is_persistent": True,
        },
        "accessibility": {
            "wheelchair": tags.get("wheelchair", "unknown"),
        },
        "brand": tags.get("brand"),
        "operator": tags.get("operator"),
        "osm_id": eid,
        "last_verified": last_verified,
    }


def main():
    """Reads the file, rewrites every record, and saves the result."""
    with open(INPUT_FILE, "r") as f:
        data = json.load(f)

    sources = [osm_to_source(el) for el in data["elements"]]

    with open(OUTPUT_FILE, "w") as f:
        json.dump(sources, f, indent=2, ensure_ascii=False)

    print(f"Transformed {len(sources)} elements → {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
