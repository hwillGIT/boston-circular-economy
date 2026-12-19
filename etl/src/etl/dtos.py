"""Defines the data transfer types of the location pipeline.

The three pipeline boundaries are:
  - RawLocation: querier to normalizer
  - NormalizedLocation: normalizer to data store (snapshot)
  - Location: merge_processor to data store (location)

NormalizedLocation and Location live in `contracts.domain`, because other
parts of the project depend on them. This file defines RawLocation, the query
description QueryArgs, and the MatchGroup alias.

Example:
    >>> from datetime import datetime, timezone
    >>> raw = RawLocation(
    ...     data_source=DataSource.OPENSTREETMAP, data_source_id="node/1",
    ...     fetched_at=datetime(2026, 1, 1, tzinfo=timezone.utc), payload={"id": 1})
    >>> raw.model_dump(mode="json")
    {'data_source': 'openstreetmap', 'data_source_id': 'node/1', 'fetched_at': '2026-01-01T00:00:00Z', 'payload': {'id': 1}}
"""

from datetime import datetime
from typing import Any, TypedDict

from contracts.domain import DataSource, NormalizedLocation, Service
from pydantic import BaseModel


class RawLocation(BaseModel):
    """Holds one location as a querier fetched it, before normalization.

    Attributes:
        data_source: The source that returned the record.
        data_source_id: The identifier of the record within its source.
        fetched_at: The time of the fetch.
        payload: The source response for this location, unchanged.
    """

    data_source: DataSource
    data_source_id: str
    fetched_at: datetime
    payload: dict

class QueryArgs(TypedDict):
    """Describes one query: how to run the querier and what its results offer.

    Attributes:
        querier: The keyword arguments of the querier constructor. They stay a
            plain dict because each source takes different arguments.
        services: The services that every location returned by this query offers.
    """

    querier: dict[str, Any]
    services: list[Service]


# The boundary between MergeProcessor.prioritize() and MergeProcessor.merge().
# A group holds the NormalizedLocation of one business, keyed by the DataSource
# that supplied it, so each source appears at most once.
MatchGroup = dict[DataSource, NormalizedLocation]
