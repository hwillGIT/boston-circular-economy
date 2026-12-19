"""Normalizes Google Places records."""

from contracts.domain import NormalizedLocation

from etl.base.normalizer import BaseNormalizer
from etl.dtos import RawLocation


class GooglePlacesNormalizer(BaseNormalizer):
    """Normalizes the records of the Google Places source."""

    def normalize(self, raw_locations: list[RawLocation]) -> list[NormalizedLocation]:
        """Accept the raw Google Places locations of a query.

        Args:
            raw_locations: The records that GooglePlacesQuerier fetched.

        Returns:
            `None`, the result of the `pass` body.
        """
        pass
