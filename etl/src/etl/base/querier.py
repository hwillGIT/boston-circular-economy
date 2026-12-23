"""Describes what every messenger has to do. A messenger goes to one source, asks a
question, and brings back everything it was told.
"""

from abc import ABC, abstractmethod

from etl.dtos import RawLocation


class BaseQuerier(ABC):
    """Write one of these for each new source."""

    @abstractmethod
    def fetch(self) -> list[RawLocation]:
        """Brings back every place that fits the question. When the source answers in
        pages, it goes through all of them.
        """
        pass
