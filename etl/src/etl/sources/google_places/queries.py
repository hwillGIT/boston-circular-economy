"""Defines the Google Places queries.

Example:
    >>> GOOGLE_PLACES_QUERY_ARGS
    []
"""
from etl.dtos import QueryArgs


# Each entry is one query that scrape_to_local runs. The list is empty.
GOOGLE_PLACES_QUERY_ARGS: list[QueryArgs] = []
