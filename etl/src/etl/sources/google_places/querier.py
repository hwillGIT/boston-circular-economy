"""Querier of the Google Places API."""

from etl.base.querier import BaseQuerier
from etl.dtos import RawLocation


class GooglePlacesQuerier(BaseQuerier):
    """Querier for the Google Places source."""

    def fetch(self) -> list[RawLocation]:
        """Run the Google Places query.

        Returns:
            None, because the method body is `pass`.
        """
        pass
