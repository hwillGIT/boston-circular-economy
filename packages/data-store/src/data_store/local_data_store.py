"""Keeps everything in plain JSON files in one folder. You can open them in any editor,
which helps when something looks odd.

- `snapshots/`: what each source told us.
- `output/`: the finished places.
"""

import json
from collections.abc import Sequence
from pathlib import Path

from contracts.domain import (
    DataSource,
    Location,
    LocationProvenance,
    NormalizedLocation,
    ServiceClaim,
)

from data_store.base import BaseDataStore

# The name of the list of places inside a file.
loc_key = "locations"
# The name of the list of services inside a file.
service_claims_key = "service_claims"


class LocalDataStore(BaseDataStore):

    """A storage room made of files."""

    def __init__(self, data_dir: Path) -> None:
        """Remembers which folder to use. The folders inside it are made when something is saved."""
        self.data_dir = data_dir
        self.snapshots_dir = data_dir / "snapshots"
        self.output_dir = data_dir / "output"

    def write_source_snapshot(
        self,
        source: DataSource,
        normalized_locations: list[NormalizedLocation],
    ) -> None:
        """Adds these places to what we already had from this source. A place with the same
        number is replaced by the newer record.
        """
        file_path = self._get_snapshot_path(source)
        existing_locations = (
            self._read_locations(file_path, NormalizedLocation) if file_path.exists() else []
        )
        merged_locations = {
            location.data_source_id: location
            for location in [*existing_locations, *normalized_locations]
        }
        self._write_locations(file_path, list(merged_locations.values()))

    def read_source_snapshot(
        self,
        source: DataSource,
    ) -> list[NormalizedLocation]:
        """Gets everything this source told us."""
        file_path = self._get_snapshot_path(source)
        return self._read_locations(file_path, NormalizedLocation)

    def write_service_claims(
        self,
        service_claims: list[ServiceClaim],
    ) -> None:
        """Adds these services to what we already had. The same one twice is kept once."""
        file_path = self._get_service_claims_path()
        existing_claims = (
            self.read_service_claims() if file_path.exists() else []
        )
        # A line has nothing in it but who offers what. Writing the same one again changes
        # nothing.
        merged_claims = {
            (
                claim.data_source,
                claim.data_source_id,
                claim.activity,
                claim.item_category,
            ): claim
            for claim in [*existing_claims, *service_claims]
        }
        claims_serialized = [
            claim.model_dump(mode="json") for claim in merged_claims.values()
        ]
        payload = {service_claims_key: claims_serialized}

        file_path.parent.mkdir(parents=True, exist_ok=True)
        with open(file_path, "w") as file:
            file.write(json.dumps(payload, indent=2))

    def read_service_claims(self) -> list[ServiceClaim]:
        """Gets everything we know about who offers what."""
        file_path = self._get_service_claims_path()
        if not file_path.exists():
            raise FileNotFoundError(file_path)

        with open(file_path, "r") as file:
            claims_serialized = json.load(file)

        return [
            ServiceClaim.model_validate(claim)
            for claim in claims_serialized[service_claims_key]
        ]

    def read_output_locations(self) -> list[Location]:
        """Gets the finished places."""
        file_path = self.output_dir / "locations.json"
        return self._read_locations(file_path, Location)

    def read_location_provenance(self) -> list[LocationProvenance]:
        """Gets which records each place was made from. Before the first run there is no
        such file, and the list is empty.
        """
        file_path = self.output_dir / "location_provenance.json"
        if not file_path.exists():
            return []
        return self._read_locations(file_path, LocationProvenance)

    def _read_locations[T: Location | NormalizedLocation | LocationProvenance](
        self, file_path: Path, model: type[T]
    ) -> list[T]:
        """Reads a file and turns every entry back into an object. An entry with the wrong
        shape stops the reading, before it can do harm further on.
        """
        if not file_path.exists():
            raise FileNotFoundError(file_path)

        with open(file_path, "r") as file:
            locations_serialized = json.load(file)

        return [
            model.model_validate(location)
            for location in locations_serialized[loc_key]
        ]

    def write_output_locations(
        self,
        output_locations: list[Location],
    ) -> None:
        """Saves the finished places, in place of the old ones."""
        file_path = self.output_dir / "locations.json"
        self._write_locations(file_path, output_locations)

    def write_location_provenance(
            self,
            output_location_provenance: list[LocationProvenance],
    ) -> None:
        """Saves which records each place was made from, in place of the old list."""
        file_path = self.output_dir / "location_provenance.json"
        self._write_locations(file_path, output_location_provenance)

    def _write_locations(
        self,
        file_path: Path,
        locations: Sequence[Location | NormalizedLocation | LocationProvenance],
    ) -> None:
        """Writes a list to a file, and makes the folder first if it is not there."""
        locations_serialized = [location.model_dump(mode="json") for location in locations]
        payload = { loc_key: locations_serialized }

        file_path.parent.mkdir(parents=True, exist_ok=True)
        with open(file_path, "w") as file:
            file.write(json.dumps(payload, indent=2))

    def _get_snapshot_path(self, source: DataSource) -> Path:
        """Where the file of a source is."""
        return self.snapshots_dir / f"{source.value}_snapshot.json"

    def _get_service_claims_path(self) -> Path:
        """Where the file with the services is."""
        return self.snapshots_dir / "service_claims.json"
