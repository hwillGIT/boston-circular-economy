"""The questions that find places by what they are, such as "every tailor". There is one
file for each group of items.
"""
from etl.dtos import QueryArgs

from etl.sources.openstreetmap.item_queries.clothing import CLOTHING_QUERY_ARGS


# All of those questions. When you add a file for another group, add its questions here.
ITEM_QUERY_ARGS: list[QueryArgs] = CLOTHING_QUERY_ARGS
