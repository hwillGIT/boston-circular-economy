"""Describes what a storage room has to be able to do, without saying how. Today everything
goes into files. A database could take over by doing the same eight things.
"""

from abc import ABC, abstractmethod

from contracts.domain import (
    DataSource,
    Location,
    LocationProvenance,
    NormalizedLocation,
    ServiceClaim,
)


class BaseDataStore(ABC):
    """The job description. Write a class that does all of this, and the data jobs can use it."""

    @abstractmethod
    def write_source_snapshot(
        self,
        source: DataSource,
        normalized_locations: list[NormalizedLocation],
    ) -> None:
        """Puts away the places one source knows. Known ones are updated, and nothing is
        ever deleted.
        """

    @abstractmethod
    def read_source_snapshot(
        self,
        source: DataSource,
    ) -> list[NormalizedLocation]:
        """Gets the places one source knows."""

    @abstractmethod
    def write_service_claims(
        self,
        service_claims: list[ServiceClaim],
    ) -> None:
        """Puts away which place offers which service. Nothing is ever deleted."""
        pass

    @abstractmethod
    def read_service_claims(self) -> list[ServiceClaim]:
        """Gets everything we know about who offers what."""
        pass

    @abstractmethod
    def write_output_locations(
        self,
        output_locations: list[Location],
    ) -> None:
        """Puts away the finished places, with doubles already merged."""

    @abstractmethod
    def read_output_locations(self) -> list[Location]:
        """Gets the finished places."""

    @abstractmethod
    def write_location_provenance(
        self,
        location_provenance: list[LocationProvenance],
    ) -> None:
        """Puts away which records each finished place was made from."""

    @abstractmethod
    def read_location_provenance(self) -> list[LocationProvenance]:
        """Gets which records each finished place was made from."""
