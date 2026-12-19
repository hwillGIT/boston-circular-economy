"""Data store that keeps each collection as an indented JSON file.

Layout under the data directory:

| File | Top-level key | Holds |
|---|---|---|
| `snapshots/<source>_snapshot.json` | `locations` | NormalizedLocations of one source |
| `snapshots/service_claims.json` | `service_claims` | ServiceClaims of all sources |
| `output/locations.json` | `locations` | merged output Locations |
| `output/location_provenance.json` | `locations` | LocationProvenance rows |

Snapshot and claim writes merge into the stored file, and output writes replace
it. Every write opens the file for writing and dumps the whole payload in one
call. A failure during the dump leaves a truncated or empty file.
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

# Top-level JSON keys of the files that the layout above lists.
loc_key = "locations"
service_claims_key = "service_claims"


class LocalDataStore(BaseDataStore):
    """Store the ETL collections as JSON files under one data directory.

    Directories are created at the first write. A read validates each stored
    item with its pydantic model.

    Example:
        >>> import tempfile
        >>> from pathlib import Path
        >>> from contracts.domain import (
        ...     Address, Availability, Contact, DataSource, NormalizedLocation)
        >>> def make(source_id, name):
        ...     return NormalizedLocation(
        ...         data_source_id=source_id, data_source=DataSource.OPENSTREETMAP,
        ...         name=name, lat=42.3, lon=-71.1, address=Address(),
        ...         contact=Contact(), services=[], availability=Availability())
        >>> with tempfile.TemporaryDirectory() as tmp:
        ...     store = LocalDataStore(Path(tmp))
        ...     store.write_source_snapshot(
        ...         DataSource.OPENSTREETMAP, [make("node/1", "One"), make("node/2", "Two")])
        ...     store.write_source_snapshot(
        ...         DataSource.OPENSTREETMAP, [make("node/2", "Two v2"), make("node/3", "Three")])
        ...     [(loc.data_source_id, loc.name)
        ...      for loc in store.read_source_snapshot(DataSource.OPENSTREETMAP)]
        [('node/1', 'One'), ('node/2', 'Two v2'), ('node/3', 'Three')]
    """

    def __init__(self, data_dir: Path) -> None:
        """Set the directory that holds the snapshot and output files.

        Args:
            data_dir: The root directory. Snapshots live in `data_dir/snapshots`
                and merged output lives in `data_dir/output`.
        """
        self.data_dir = data_dir
        self.snapshots_dir = data_dir / "snapshots"
        self.output_dir = data_dir / "output"

    def write_source_snapshot(
        self,
        source: DataSource,
        normalized_locations: list[NormalizedLocation],
    ) -> None:
        """Merge the locations into the stored snapshot of one source.

        A location replaces the stored location with the same `data_source_id`.
        Other stored locations stay, and a new location goes to the end.

        Args:
            source: The data source whose snapshot file is written.
            normalized_locations: The locations to create or update.
        """
        # Step 1: load the stored snapshot, if the file exists, as the base of the merge.
        file_path = self._get_snapshot_path(source)
        existing_locations = (
            self._read_locations(file_path, NormalizedLocation) if file_path.exists() else []
        )
        # Step 2: key by `data_source_id`. A later entry replaces an earlier one,
        # so an incoming location wins over the stored location.
        merged_locations = {
            location.data_source_id: location
            for location in [*existing_locations, *normalized_locations]
        }
        # Step 3: write the merged list back to the same file.
        self._write_locations(file_path, list(merged_locations.values()))

    def read_source_snapshot(
        self,
        source: DataSource,
    ) -> list[NormalizedLocation]:
        """Load the stored snapshot of one source.

        Args:
            source: The data source whose snapshot file is read.

        Returns:
            The stored NormalizedLocations, in file order.

        Raises:
            FileNotFoundError: The snapshot file of the source is missing.
        """
        file_path = self._get_snapshot_path(source)
        return self._read_locations(file_path, NormalizedLocation)

    def write_service_claims(
        self,
        service_claims: list[ServiceClaim],
    ) -> None:
        """Merge the claims into the stored ServiceClaims.

        A claim is its identity: data source, `data_source_id`, activity, and
        item category. A claim that is already stored stays as one copy.

        Args:
            service_claims: The claims to create or update.
        """
        # Step 1: load the stored claims, if the file exists, as the base of the merge.
        file_path = self._get_service_claims_path()
        existing_claims = (
            self.read_service_claims() if file_path.exists() else []
        )
        # Step 2: key by the identity tuple. A claim is its identity,
        # so a repeated claim collapses into one copy.
        merged_claims = {
            (
                claim.data_source,
                claim.data_source_id,
                claim.activity,
                claim.item_category,
            ): claim
            for claim in [*existing_claims, *service_claims]
        }
        # Step 3: serialize the merged claims under the `service_claims` key.
        claims_serialized = [
            claim.model_dump(mode="json") for claim in merged_claims.values()
        ]
        payload = {service_claims_key: claims_serialized}

        # Step 4: create the directory if needed, then replace the file contents.
        file_path.parent.mkdir(parents=True, exist_ok=True)
        with open(file_path, "w") as file:
            file.write(json.dumps(payload, indent=2))

    def read_service_claims(self) -> list[ServiceClaim]:
        """Load the stored ServiceClaims of all sources.

        Returns:
            The stored claims, in file order.

        Raises:
            FileNotFoundError: The claims file is missing.
        """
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
        """Load the merged output locations.

        Returns:
            The stored Locations, in file order.

        Raises:
            FileNotFoundError: The output locations file is missing.
        """
        file_path = self.output_dir / "locations.json"
        return self._read_locations(file_path, Location)

    def read_location_provenance(self) -> list[LocationProvenance]:
        """Load the rows that link each output Location to its source records.

        Returns:
            The stored LocationProvenance rows, or an empty list before the first
            write.
        """
        file_path = self.output_dir / "location_provenance.json"
        if not file_path.exists():
            return []
        return self._read_locations(file_path, LocationProvenance)

    def _read_locations[T: Location | NormalizedLocation | LocationProvenance](
        self, file_path: Path, model: type[T]
    ) -> list[T]:
        """Read the `locations` list of one JSON file as instances of `model`.

        Raises:
            FileNotFoundError: `file_path` is missing.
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
        """Replace the stored output locations with the given list.

        Args:
            output_locations: The merged Locations. The stored file holds exactly
                this list afterwards.
        """
        file_path = self.output_dir / "locations.json"
        self._write_locations(file_path, output_locations)

    def write_location_provenance(
            self,
            output_location_provenance: list[LocationProvenance],
    ) -> None:
        """Replace the stored provenance rows with the given list.

        Args:
            output_location_provenance: The LocationProvenance rows. The stored
                file holds exactly this list afterwards.
        """
        file_path = self.output_dir / "location_provenance.json"
        self._write_locations(file_path, output_location_provenance)

    def _write_locations(
        self,
        file_path: Path,
        locations: Sequence[Location | NormalizedLocation | LocationProvenance],
    ) -> None:
        """Write the models as indented JSON under the `locations` key.

        The parent directory is created when it is missing, and the file
        contents are replaced.
        """
        locations_serialized = [location.model_dump(mode="json") for location in locations]
        payload = { loc_key: locations_serialized }

        file_path.parent.mkdir(parents=True, exist_ok=True)
        with open(file_path, "w") as file:
            file.write(json.dumps(payload, indent=2))

    def _get_snapshot_path(self, source: DataSource) -> Path:
        return self.snapshots_dir / f"{source.value}_snapshot.json"

    def _get_service_claims_path(self) -> Path:
        return self.snapshots_dir / "service_claims.json"
