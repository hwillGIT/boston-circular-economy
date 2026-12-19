"""Queries OpenStreetMap through the Overpass API.

fetch() runs three steps. It builds one Overpass query from the tag filters.
It posts the query with retries and reads the `elements` of the response. It
wraps each element as a RawLocation.
"""

import time
from datetime import datetime, timezone

import httpx
from contracts.domain import DataSource

from etl.base.querier import BaseQuerier
from etl.dtos import RawLocation

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
# Overpass asks clients to identify themselves.
USER_AGENT = "boston-circular-economy-etl/0.1 (https://github.com/codeforboston/boston-circular-economy)"
# Status codes of an overloaded or failing Overpass server, which a later attempt
# can pass: 429 too many requests, 502, 503 and 504 server errors.
RETRYABLE = {429, 502, 503, 504}


# The search area in degrees: south, west, north, east.
DEFAULT_BBOX = (42.2, -71.2, 42.5, -70.9)

class OverpassError(RuntimeError):
    """Signals an Overpass response with a status other than 200.

    The message holds the status and the first 500 characters of the body.

    Attributes:
        status_code: The HTTP status of the response.
    """

    def __init__(self, status_code: int, body: str):
        super().__init__(f"Overpass returned {status_code}: {body[:500]}")
        self.status_code = status_code

class OpenStreetMapQuerier(BaseQuerier):
    """Returns the OpenStreetMap elements matching tag filters."""

    def __init__(self, tag_filters: list[str], bbox=DEFAULT_BBOX, timeout_s: int = 60):
        """Set the filters, the search area, and the time limit of the query.

        Args:
            tag_filters: Overpass selector strings, such as `["shop"="tailor"]`.
                One query unions all of them.
            bbox: The search area as (south, west, north, east) in degrees.
                Defaults to DEFAULT_BBOX.
            timeout_s: The Overpass server time limit in seconds. The HTTP
                request waits `timeout_s + 10` seconds. Defaults to 60.
        """
        self.tag_filters = tag_filters
        self.bbox = bbox
        self.timeout_s = timeout_s

    def fetch(self) -> list[RawLocation]:
        """Query Overpass and return one RawLocation for each element found.

        Returns:
            RawLocations with `data_source` OPENSTREETMAP and `data_source_id`
            of the form `type/id`, such as `node/1`. The `payload` is the
            Overpass element.

        Raises:
            OverpassError: Overpass answers with a status other than 200 after
                the retries of `_run`.
            httpx.HTTPError: The request fails before a response arrives.
        """
        # Step 1: build the query text from the filters and the bbox.
        query = self._build_query()
        # Step 2: post the query of step 1 and take the `elements` of the reply.
        elements = self._run(query)
        # Step 3: wrap the elements of step 2 as RawLocations.
        return self._to_raw_locations(elements)

    def _build_query(self) -> str:
        """Build the Overpass Query Language (QL) text that unions all tag filters
        inside the bbox.

        The query asks for JSON output and the center point of each way.

        Example:
            >>> OpenStreetMapQuerier(['["shop"="tailor"]'])._build_query()
            '[out:json][timeout:60];(nwr["shop"="tailor"](42.2,-71.2,42.5,-70.9););out center;'
        """
        s, w, n, e = self.bbox
        bbox = f"({s},{w},{n},{e})"
        lines = "".join(f"nwr{f}{bbox};" for f in self.tag_filters)
        return f"[out:json][timeout:{self.timeout_s}];({lines});out center;"

    def _run(self, query: str, attempts: int = 3) -> list[dict]:
        """Post the query to Overpass and return the `elements` of the reply.

        A status in RETRYABLE waits 5 seconds, then 10 seconds, and posts again.
        The last attempt raises OverpassError.

        Args:
            query: The Overpass QL text.
            attempts: Caps the number of posts. Defaults to 3.

        Raises:
            OverpassError: The reply has a status other than 200 and outside
                RETRYABLE, or the last attempt has a status in RETRYABLE.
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
                time.sleep(2 ** attempt * 5)
                continue
            raise OverpassError(response.status_code, response.text)

    def _to_raw_locations(self, elements: list[dict]) -> list[RawLocation]:
        """Wrap Overpass elements as RawLocations that share one `fetched_at`.

        The key `type/id` is the identifier that OpenStreetMap assigns, so it is
        stable between runs. A later element with the same key replaces an
        earlier one, and the result keeps the order of first appearance.

        Example:
            >>> q = OpenStreetMapQuerier([])
            >>> elements = [{"type": "node", "id": 1, "lon": 2},
            ...             {"type": "node", "id": 1, "lon": 3},
            ...             {"type": "way", "id": 1}]
            >>> [(r.data_source_id, r.payload.get("lon"))
            ...  for r in q._to_raw_locations(elements)]
            [('node/1', 3), ('way/1', None)]
        """
        # Step 1: stamp every record with one fetch time.
        now = datetime.now(timezone.utc)
        by_id: dict[str, RawLocation] = {}
        # Step 2: key each element by `type/id`. The dict keeps one record per key.
        for el in elements:
            key = f"{el['type']}/{el['id']}"
            by_id[key] = RawLocation(
                data_source=DataSource.OPENSTREETMAP,
                data_source_id=key,
                fetched_at=now,
                payload=el,
            )
        return list(by_id.values())
