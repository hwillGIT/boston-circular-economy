"""Every question we ask OpenStreetMap.

- `item_queries/`: finds places by what they are.
- `org_queries.py`: finds places by who runs them.

A place can turn up in more than one answer. That is fine, because the doubles are taken out
later.
"""
from etl.dtos import QueryArgs

from etl.sources.openstreetmap.item_queries import ITEM_QUERY_ARGS
from etl.sources.openstreetmap.org_queries import ORG_QUERY_ARGS


# The full list, in the order they are asked.
OPENSTREETMAP_QUERY_ARGS: list[QueryArgs] = ITEM_QUERY_ARGS + ORG_QUERY_ARGS
