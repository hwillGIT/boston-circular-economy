"""Normalizes OpenStreetMap records."""

from contracts.domain import NormalizedLocation

from etl.base.normalizer import BaseNormalizer
from etl.dtos import RawLocation


class OpenStreetMapNormalizer(BaseNormalizer):
    """Normalizes the records of the OpenStreetMap source."""

    def normalize(self, raw_locations: list[RawLocation]) -> list[NormalizedLocation]:
        """Accept the raw OpenStreetMap locations of a query.

        Args:
            raw_locations: The records that OpenStreetMapQuerier fetched.

        Returns:
            `None`, the result of the `pass` body.
        """
        pass
