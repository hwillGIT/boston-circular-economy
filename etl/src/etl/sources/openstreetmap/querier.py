"""The messenger that asks OpenStreetMap for places.

It uses Overpass, a free service run by volunteers. So we say who we are, ask no more than
we need, and wait patiently when it is busy.
"""

import time
from datetime import datetime, timezone

import httpx
from contracts.domain import DataSource

from etl.base.querier import BaseQuerier
from etl.dtos import RawLocation

# Where Overpass takes questions.
OVERPASS_URL = "https://overpass-api.de/api/interpreter"
# Tells the people behind Overpass who is asking, and where to find us. They want to know.
USER_AGENT = "boston-circular-economy-etl/0.1 (https://github.com/codeforboston/boston-circular-economy)"
# Answers that mean "I am busy, come back later". Any other mistake is ours, and asking
# again will not help.
RETRYABLE = {429, 502, 503, 504}


# The area we look in: Boston and the towns around it. The order is south, west, north,
# east.
DEFAULT_BBOX = (42.2, -71.2, 42.5, -70.9)  # south, west, north, east

class OverpassError(RuntimeError):
    """Overpass said no. `status_code` tells what kind of no it was."""

    def __init__(self, status_code: int, body: str):
        """Keeps the first part of the answer, because it usually says what was wrong."""
        super().__init__(f"Overpass returned {status_code}: {body[:500]}")
        self.status_code = status_code

class OpenStreetMapQuerier(BaseQuerier):

    """Asks one question. It can hold several labels, and a place only needs one of them."""

    def __init__(self, tag_filters: list[str], bbox=DEFAULT_BBOX, timeout_s: int = 60):
        """Remembers the labels, the area, and how many seconds we are willing to wait. A
        label looks like '["shop"="tailor"]'.
        """
        self.tag_filters = tag_filters
        self.bbox = bbox
        self.timeout_s = timeout_s

    def fetch(self) -> list[RawLocation]:
        """Asks the question, and brings back what was found."""
        query = self._build_query()
        elements = self._run(query)
        return self._to_raw_locations(elements)

    def _build_query(self) -> str:
        """Writes the question in the language of Overpass. `nwr` means points, outlines,
        and groups of them. `out center` asks for the middle of the last two.
        """
        s, w, n, e = self.bbox
        bbox = f"({s},{w},{n},{e})"
        lines = "".join(f"nwr{f}{bbox};" for f in self.tag_filters)
        return f"[out:json][timeout:{self.timeout_s}];({lines});out center;"

    def _run(self, query: str, attempts: int = 3) -> list[dict]:
        """Sends the question. When Overpass is busy, it waits 5 seconds, then 10, and then
        gives up.
        """
        for attempt in range(attempts):
            response = httpx.post(
                OVERPASS_URL, data={"data": query},
                timeout=self.timeout_s + 10,
                headers={"User-Agent": USER_AGENT},
            )
            if response.status_code == 200:
                body = response.json()
                return body["elements"]
            if response.status_code in RETRYABLE and attempt < attempts - 1:
                time.sleep(2 ** attempt * 5)   # 5s, 10s
                continue
            raise OverpassError(response.status_code, response.text)

    def _to_raw_locations(self, elements: list[dict]) -> list[RawLocation]:
        """Puts every answer into a `RawLocation`. A place that comes back twice is kept once."""
        now = datetime.now(timezone.utc)
        by_id: dict[str, RawLocation] = {}
        for el in elements:
            key = f"{el['type']}/{el['id']}"          # stable native ID
            by_id[key] = RawLocation(                 # dict = dedup by ID
                data_source=DataSource.OPENSTREETMAP,
                data_source_id=key,
                fetched_at=now,
                payload=el,
            )
        return list(by_id.values())
