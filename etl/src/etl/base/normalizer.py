"""Describes what every translator has to do. Each source has its own way of describing a
place, and a translator turns that into ours.
"""

from abc import ABC, abstractmethod

from contracts.domain import NormalizedLocation

from etl.dtos import RawLocation


class BaseNormalizer(ABC):
    """Write one of these for each new source."""

    @abstractmethod
    def normalize(self, raw_locations: list[RawLocation]) -> list[NormalizedLocation]:
        """Rewrites what a source sent as places in our own words."""
        pass
