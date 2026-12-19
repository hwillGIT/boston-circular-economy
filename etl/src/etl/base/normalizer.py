"""Interface of a source normalizer: the step between a querier and the data store."""

from abc import ABC, abstractmethod

from contracts.domain import NormalizedLocation

from etl.dtos import RawLocation


class BaseNormalizer(ABC):
    """Interface that maps the RawLocations of one data source to the shared schema."""

    @abstractmethod
    def normalize(self, raw_locations: list[RawLocation]) -> list[NormalizedLocation]:
        """Transform raw locations into NormalizedLocations.

        Args:
            raw_locations: The records that the querier of the same source fetched.

        Returns:
            The NormalizedLocations, with the source-specific fields mapped to
            the shared schema.
        """
        pass
