#!/usr/bin/env python3
"""
Transform OSM Overpass API data into the Circular Economy Source Schema.

Reads:  broad-search-00.json  (raw Overpass response)
Writes: sources.json  (array of source objects)

Each Overpass element becomes one source object. Its activities come from
the `shop`, `repair`, `second_hand` and `rental` tags. Its materials come from
the `shop` tag and from keywords in the name and description.
"""

import json
import os

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
INPUT_FILE = os.path.join(SCRIPT_DIR, "broad-search-00.json")
OUTPUT_FILE = os.path.join(SCRIPT_DIR, "sources.json")

# Activities that a `shop` tag value implies.
ACTIVITY_MAP = {
    "charity": {"donate", "resell"},
    "second_hand": {"resell", "reuse"},
    "tailor": {"alter", "repair"},
    "repair": {"repair"},
    "tyres": {"repair"},
    "computer": set(),
    "musical_instrument": set(),
}

# Material categories that a `shop` tag value implies.
MATERIAL_MAP = {
    "tailor": {"clothing"},
    "computer": {"electronics"},
    "tyres": {"tires"},
    "musical_instrument": {"musical_instruments"},
}

# Keywords scanned in name / name:en / description to add material categories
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
    """Derive circular_activities from OpenStreetMap (OSM) tags.

    Args:
        tags: The `tags` of one OSM element.

    Returns:
        The sorted activity names. The `shop` value adds the activities of
        ACTIVITY_MAP. A `repair` tag other than `no` adds `repair`. A
        `second_hand` tag of `yes` or `only` adds `resell` and `reuse`. A
        `rental` tag of `yes` adds `rent`.

    Example:
        >>> infer_activities({"shop": "tailor"})
        ['alter', 'repair']
        >>> infer_activities({"shop": "charity", "rental": "yes"})
        ['donate', 'rent', 'resell']
    """
    activities: set[str] = set()
    shop = tags.get("shop", "")

    # Step 1: take the activities of the shop type.
    activities.update(ACTIVITY_MAP.get(shop, set()))

    # Step 2: a `repair` tag adds repair. The value is `yes` or a
    # semicolon-delimited list such as "pump;motor".
    repair_val = tags.get("repair", "")
    if repair_val and repair_val != "no":
        activities.add("repair")

    # Step 3: a `second_hand` tag adds resell and reuse.
    if tags.get("second_hand") in ("yes", "only"):
        activities.add("resell")
        activities.add("reuse")

    # Step 4: a `rental` tag adds rent.
    if tags.get("rental") == "yes":
        activities.add("rent")

    # Step 5: sort the set, so the output order stays stable between runs.
    return sorted(activities)


def infer_materials(tags: dict) -> list[str]:
    """Derive material_categories from OSM tags.

    Args:
        tags: The `tags` of one OSM element.

    Returns:
        The sorted material categories. The `shop` value adds the categories of
        MATERIAL_MAP. Each keyword of MATERIAL_KEYWORDS found in the lowercased
        `name`, `name:en` and `description` adds its category.

    Example:
        >>> infer_materials({"shop": "tailor", "name": "Vintage Guitar Shop"})
        ['clothing', 'musical_instruments']
    """
    materials: set[str] = set()
    shop = tags.get("shop", "")

    # Step 1: take the categories of the shop type.
    materials.update(MATERIAL_MAP.get(shop, set()))

    # Step 2: join the three text tags into one lowercase string for the keyword scan.
    text = " ".join(
        [
            tags.get("name", ""),
            tags.get("name:en", ""),
            tags.get("description", ""),
        ]
    ).lower()

    # Step 3: a category joins the result when any of its keywords occurs in the text.
    for category, keywords in MATERIAL_KEYWORDS.items():
        if any(kw in text for kw in keywords):
            materials.add(category)

    # Step 4: sort the set, so the output order stays stable between runs.
    return sorted(materials)


def build_address(tags: dict) -> dict:
    """Build address sub-object from addr:* tags.

    Args:
        tags: The `tags` of one OSM element.

    Returns:
        A dict with `street`, `city`, `state` and `postcode`. `street` joins
        `addr:housenumber` and `addr:street` with a space, or holds the one
        of them that is present. A missing part is None.

    Example:
        >>> build_address({"addr:housenumber": "12", "addr:street": "Main St"})["street"]
        '12 Main St'
    """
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
    """Build contact sub-object from phone/email/website/social tags.

    Args:
        tags: The `tags` of one OSM element.

    Returns:
        A dict with `phone`, `email`, `website` and `social`. `phone` and
        `website` fall back to the `contact:` form of the tag. `social` is a
        dict of the `contact:facebook` and `contact:instagram` values that are
        present, or None.

    Example:
        >>> build_contact({"contact:phone": "555", "contact:facebook": "fb"})
        {'phone': '555', 'email': None, 'website': None, 'social': {'facebook': 'fb'}}
    """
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
    """Transform one OSM element into a circular economy source.

    Args:
        element: One Overpass element with `type` and `id`. A node carries
            `lat` and `lon`. Any other type carries them under `center`.

    Returns:
        The source dict. `source_id` is `osm-<type>-<id>`, `source_type` is
        `organization`, and `availability.is_persistent` is True. The helper
        functions above build `address`, `contact`, `circular_activities` and
        `material_categories`. `last_verified` is the `check_date` tag, or
        `check_date:opening_hours` when that is absent.

    Raises:
        KeyError: The element lacks `type`, `id`, or its coordinates.

    Example:
        >>> osm_to_source({"type": "way", "id": 5, "center": {"lat": 1.5, "lon": 2.5},
        ...                "tags": {"name": "X", "check_date": "2024-01-01"}})["source_id"]
        'osm-way-5'
    """
    tags = element.get("tags", {})
    etype = element["type"]
    eid = element["id"]

    # Step 1: read the coordinates, which a node holds directly and any other
    # element holds under `center`.
    if etype == "node":
        lat, lon = element["lat"], element["lon"]
    else:
        lat = element["center"]["lat"]
        lon = element["center"]["lon"]

    # Step 2: take the `check_date` tag, or `check_date:opening_hours` when that tag is absent.
    last_verified = tags.get("check_date") or tags.get("check_date:opening_hours")

    # Step 3: assemble the source object from steps 1 and 2 and the helper results.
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
    """Transform every element of INPUT_FILE and write the result to OUTPUT_FILE.

    The output is a JSON array with two-space indentation and non-ASCII
    characters kept. The function prints `Transformed <count> elements → <path>`.
    """
    # Step 1: load the raw Overpass response.
    with open(INPUT_FILE, "r") as f:
        data = json.load(f)

    # Step 2: transform each element of the response.
    sources = [osm_to_source(el) for el in data["elements"]]

    # Step 3: write the sources of step 2 as one JSON array.
    with open(OUTPUT_FILE, "w") as f:
        json.dump(sources, f, indent=2, ensure_ascii=False)

    print(f"Transformed {len(sources)} elements → {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
