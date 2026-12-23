"""Will translate Google's records into ours. It is not written yet (#113), and no Google
questions are asked until it is.
"""

from contracts.domain import NormalizedLocation

from etl.base.normalizer import BaseNormalizer
from etl.dtos import RawLocation


class GooglePlacesNormalizer(BaseNormalizer):

    """The translator for Google Places."""

    def normalize(self, raw_locations: list[RawLocation]) -> list[NormalizedLocation]:
        """Does nothing yet."""
        pass
