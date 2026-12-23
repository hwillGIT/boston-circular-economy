"""The questions we want to ask Google."""

from contracts.domain import Activity, ItemCategory, Service

from etl.dtos import QueryArgs


# Shoe repair, within 10 kilometers of downtown Boston.
SHOE_REPAIR_QUERY: QueryArgs = {
    "querier": {
        "text_query": "shoe repair",
        "latitude": 42.3601,
        "longitude": -71.0589,
        "radius_m": 10000,
    },
    "services": [
        Service(activity=Activity.REPAIR_PAID, item_category=ItemCategory.SHOES),
    ],
}

# The questions that are really asked. There are none yet, because nobody can translate the
# answers (#113).
GOOGLE_PLACES_QUERY_ARGS: list[QueryArgs] = []