"""The messenger that asks Google for places.

Google charges for questions, and more for some details than for others. So this file asks
for as little as it can.
"""

import os
from datetime import datetime, timezone
from time import sleep

import httpx
from contracts.domain import DataSource

from etl.base.querier import BaseQuerier
from etl.dtos import RawLocation


# Where Google takes questions.
TEXT_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText"

# The details we ask for. Phone numbers, websites, and opening hours put us in a higher
# price class, so add nothing here that we do not really need.
FIELD_MASK = (
    "places.id,places.displayName,places.location,places.addressComponents,"
    "places.nationalPhoneNumber,places.websiteUri,places.regularOpeningHours,"
    "nextPageToken"
)


class GooglePlacesQuerier(BaseQuerier):
    """Asks one question, such as "shoe repair", around one spot on the map."""

    def __init__(
        self,
        text_query: str,
        latitude: float,
        longitude: float,
        radius_m: float,
    ):
        """Remembers the question, the middle of the circle, and how far around it to look."""
        self.text_query = text_query
        self.latitude = latitude
        self.longitude = longitude
        self.radius_m = radius_m

    def fetch(self) -> list[RawLocation]:
        """Asks the question and goes through every page of the answer.

        It needs a key in GOOGLE_API_KEY. A place that turns up on two pages is kept once.
        """
        api_key = os.environ.get("GOOGLE_API_KEY")
        if not api_key:
            raise RuntimeError("GOOGLE_API_KEY is not set")

        body = {
            "textQuery": self.text_query,
            "locationBias": {
                "circle": {
                    "center": {
                        "latitude": self.latitude,
                        "longitude": self.longitude,
                    },
                    "radius": self.radius_m,
                },
            },
        }
        headers = {
            "X-Goog-Api-Key": api_key,
            "X-Goog-FieldMask": FIELD_MASK,
        }

        locations: list[RawLocation] = []
        seen_ids: set[str] = set()

        with httpx.Client(timeout=30) as client:
            while True:
                page = self._fetch_page(client, body, headers)
                fetched_at = datetime.now(timezone.utc)


                for place in page.get("places", []):
                    place_id = place["id"]
                    if place_id in seen_ids:
                        continue
                    seen_ids.add(place_id)

                    locations.append(
                        RawLocation(
                            data_source=DataSource.GOOGLE_PLACES,
                            data_source_id=place_id,
                            fetched_at=fetched_at,
                            payload=place,
                        )
                    )


                next_page_token = page.get("nextPageToken")
                if not next_page_token:
                    break
                # Google hands out a `nextPageToken`, and wants it back as `pageToken`.
                body["pageToken"] = next_page_token

        return locations

    def _fetch_page(self, client: httpx.Client, body: dict, headers: dict) -> dict:
        """Gets one page. When Google is busy or the connection fails, it waits a moment
        and tries again, up to three times. A mistake in the question itself is not
        tried again.
        """
        max_attempts = 3

        for attempt in range(1, max_attempts + 1):
            try:
                response = client.post(TEXT_SEARCH_URL, json=body, headers=headers)
            except (httpx.ConnectError, httpx.ConnectTimeout):
                if attempt == max_attempts:
                    raise
            else:
                status = response.status_code
                retryable = status == 429 or 500 <= status < 600

                if not retryable or attempt == max_attempts:
                    response.raise_for_status()
                    return response.json()

            sleep(2 ** (attempt - 1))