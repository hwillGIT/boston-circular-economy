"""Defines the storage interface for the extract, transform, load (ETL) collections.

A data store persists four collections. They are the NormalizedLocations of
each source, the ServiceClaims of all sources, the merged output Locations, and
the LocationProvenance rows. A provenance row links an output Location to its
source records. Each collection has one write method and one read method.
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
    """Stores the four ETL collections, as the interface of a backend."""

    @abstractmethod
    def write_source_snapshot(
        self,
        source: DataSource,
        normalized_locations: list[NormalizedLocation],
    ) -> None:
        """Create or update the NormalizedLocations of one source.

        Locations already stored for the source stay in the snapshot.

        Args:
            source: The data source whose snapshot changes.
            normalized_locations: The locations to create or update.
        """

    @abstractmethod
    def read_source_snapshot(
        self,
        source: DataSource,
    ) -> list[NormalizedLocation]:
        """Load the latest NormalizedLocation snapshot of one source.

        Args:
            source: The data source whose snapshot is read.

        Returns:
            The NormalizedLocations stored for the source.
        """

    @abstractmethod
    def write_service_claims(
        self,
        service_claims: list[ServiceClaim],
    ) -> None:
        """Create or update the ServiceClaims of all sources.

        Claims already stored stay in the store.

        Args:
            service_claims: The claims to create or update.
        """
        pass

    @abstractmethod
    def read_service_claims(self) -> list[ServiceClaim]:
        """Load the ServiceClaims of all sources.

        Returns:
            Every ServiceClaim stored.
        """
        pass

    @abstractmethod
    def write_output_locations(
        self,
        output_locations: list[Location],
    ) -> None:
        """Persist the merged locations that remain after deduplication across sources.

        Args:
            output_locations: The merged Locations to store.
        """

    @abstractmethod
    def read_output_locations(self) -> list[Location]:
        """Load the merged locations that remain after deduplication across sources.

        Returns:
            The stored output Locations.
        """

    @abstractmethod
    def write_location_provenance(
        self,
        location_provenance: list[LocationProvenance],
    ) -> None:
        """Persist the rows that link each output Location to its source records.

        Args:
            location_provenance: The LocationProvenance rows to store.
        """

    @abstractmethod
    def read_location_provenance(self) -> list[LocationProvenance]:
        """Load the rows that link each output Location to its source records.

        Returns:
            The stored LocationProvenance rows.
        """
