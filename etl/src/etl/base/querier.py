"""Interface of a source querier: the first step of the pipeline."""

from abc import ABC, abstractmethod

from etl.dtos import RawLocation


class BaseQuerier(ABC):
    """Interface that retrieves the raw locations of one data source."""

    @abstractmethod
    def fetch(self) -> list[RawLocation]:
        """Retrieve the raw locations of the source.

        Returns:
            Every location that the source returns for the query. An
            implementation pages through the API when the source requires it.
        """
        pass
