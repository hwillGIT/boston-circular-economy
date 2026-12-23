"""The shapes in which places travel through the data jobs.

Think of a workshop with three benches. On each one, the same place looks a bit more
finished:

1. `RawLocation`: exactly what a source sent.
2. `NormalizedLocation`: rewritten in our own words.
3. `Location`: doubles are merged, and it is ready for the site.

The last two are in `contracts.domain`, because the server uses them as well.
"""

from datetime import datetime
from typing import Any, TypedDict

from contracts.domain import DataSource, NormalizedLocation, Service
from pydantic import BaseModel

"""
DTOs for the location pipeline.

The three pipeline boundaries are:
  - RawLocation: querier → normalizer
  - NormalizedLocation: normalizer → data store (snapshot)
  - Location: merge_processor → data store (location)

Everything else in this file is a supporting type for NormalizedLocation.

Data objects migrated to contracts.domain, which is a dependency by other parts of the project.
"""

class RawLocation(BaseModel):
    """A place exactly as a source sent it."""

    # Who sent it.
    data_source: DataSource
    # The number that source gave it.
    data_source_id: str
    # When we asked.
    fetched_at: datetime
    # Everything the source said, untouched.
    payload: dict

class QueryArgs(TypedDict):
    """One question to a source, together with what the answer tells us."""

    # What the messenger needs to ask the question. Every source needs something else, so
    # this is a plain dictionary.
    querier: dict[str, Any]
    # What every place in the answer offers. Whoever turns up in a search for tailors
    # repairs clothes.
    services: list[Service]

# All records about one real place, with at most one from each source. A source that does
# not know the place is left out, and there is always at least one.
MatchGroup = dict[DataSource, NormalizedLocation]
