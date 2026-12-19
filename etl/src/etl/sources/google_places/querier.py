"""Queries the Google Places API."""

from etl.base.querier import BaseQuerier
from etl.dtos import RawLocation


class GooglePlacesQuerier(BaseQuerier):
    """Queries the Google Places source."""

    def fetch(self) -> list[RawLocation]:
        """Run the Google Places query.

        Returns:
            `None`, the result of the `pass` body.
        """
        pass
