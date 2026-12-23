"""A shopping list: everything the repair actions need from a database. `persistence/`
delivers it, and a test can get by with much less.

The list has two halves. Reading works at any time. Saving only works with the unit that
`storage.transaction()` gives, so nobody can forget to save things together.
"""

from contextlib import AbstractContextManager
from typing import Protocol
from uuid import UUID

from events.storage import EventOutbox

from repairs.models import Clinic, ClinicRepairRequest, LockedRequest, RepairRequestInput, StageChangeInput
from repairs.stages import ChangedBy, Stage


class ClinicList(Protocol):
    """The clinics, for reading."""

    def list_all(self) -> list[Clinic]:
        """Gives every clinic."""

    def exists(self, location_id: str) -> bool:
        """Says whether this place is a clinic."""

    def find_by_key_hash(self, key_hash: str) -> Clinic | None:
        """Finds a clinic by the fingerprint of its key."""


class ClinicStore(ClinicList, Protocol):
    """The clinics, for reading and saving."""

    def save(self, clinic: Clinic, key_hash: str) -> None:
        """Adds a clinic, or gives a known one a new name and key."""


class RepairRequestList(Protocol):
    """The repair requests, for reading."""

    def find(self, tracking_code: str) -> ClinicRepairRequest | None:
        """Finds a request by its tracking code."""

    def list_for_clinic(self, clinic_id: str) -> list[ClinicRepairRequest]:
        """Gives the requests of one clinic."""


class RepairRequestStore(RepairRequestList, Protocol):
    """The repair requests, for reading and saving."""

    def add(self, request: RepairRequestInput, tracking_code: str, stage: Stage) -> int | None:
        """Saves a new request and gives its number, or nothing when this one was saved before."""
        ...

    def tracking_code_of(self, submission_id: UUID) -> str:
        """Gives the tracking code of a request that was saved before."""

    def lock(self, tracking_code: str, clinic_id: str | None) -> LockedRequest | None:
        """Finds a request, and makes anyone else who wants to change it wait until we are done."""
        ...

    def save_stage(self, request_id: int, change: StageChangeInput) -> None:
        """Saves the stage a request is in now."""

    def add_change(
        self, request_id: int, stage: Stage, changed_by: ChangedBy, note: str | None
    ) -> None:
        """Adds a line to the history of a request."""

    def delete_contact(self, request_id: int) -> None:
        """Deletes the name, email address, and phone number of one request."""

    def delete_contacts_older_than(self, days: int) -> None:
        """Deletes the contact details of every request older than this."""


class RepairUnit(Protocol):
    """Everything a repair action can save. It is saved together, or not at all."""

    @property
    def clinics(self) -> ClinicStore:
        """The clinics."""

    @property
    def repair_requests(self) -> RepairRequestStore:
        """The repair requests."""

    @property
    def events(self) -> EventOutbox:
        """The tray for events, so others can hear what happened."""


class RepairStorage(Protocol):
    """The part of the database that the repair actions may touch."""

    @property
    def clinics(self) -> ClinicList:
        """The clinics, for reading."""

    @property
    def repair_requests(self) -> RepairRequestList:
        """The repair requests, for reading."""

    def transaction(self) -> AbstractContextManager[RepairUnit]:
        """Opens a transaction. Everything saved with the unit it gives is saved together, or not
        at all.
        """
        ...
