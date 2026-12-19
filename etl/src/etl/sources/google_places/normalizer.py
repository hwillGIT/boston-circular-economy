"""Normalizer of Google Places records."""

from contracts.domain import NormalizedLocation

from etl.base.normalizer import BaseNormalizer
from etl.dtos import RawLocation


class GooglePlacesNormalizer(BaseNormalizer):
    """Normalizer for the Google Places source."""

    def normalize(self, raw_locations: list[RawLocation]) -> list[NormalizedLocation]:
        """Accept the raw Google Places locations of a query.

        Args:
            raw_locations: The records that GooglePlacesQuerier fetched.

        Returns:
            None, because the method body is `pass`.
        """
        pass
