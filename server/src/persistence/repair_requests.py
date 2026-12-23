"""Saves repair requests in the database, and finds them again.

Names and phone numbers have a table of their own. That way they can be deleted, while the
request itself stays for our counts.
"""

from uuid import UUID

from repairs.models import ClinicRepairRequest, LockedRequest, RepairRequestInput, StageChangeInput
from repairs.stages import ChangedBy, Stage

from persistence.connection import Connection


class RepairRequestReader:
    """The drawer where repair requests are kept, open for looking."""

    def __init__(self, connection: Connection) -> None:
        """Shares the connection with the other drawers."""
        self._connection = connection

    def find(self, tracking_code: str) -> ClinicRepairRequest | None:
        """Finds a request by its tracking code."""
        found = self._read("r.tracking_code = %s", tracking_code)
        return found[0] if found else None

    def list_for_clinic(self, clinic_id: str) -> list[ClinicRepairRequest]:
        """Gives the requests of one clinic, oldest first."""
        return self._read("r.clinic_id = %s", clinic_id)

    def _read(self, condition: str, value: str) -> list[ClinicRepairRequest]:
        """Reads requests with their clinic, contact details, and history. The condition
        always comes from this file and never from a visitor.
        """
        rows = self._connection.execute(
            f"""
            SELECT r.*, clinics.name AS clinic_name, contact.name, contact.email, contact.phone,
                (SELECT json_agg(json_build_object(
                            'stage', c.stage, 'note', c.note, 'changed_at', c.changed_at) ORDER BY c.id)
                 FROM repair_request_changes c WHERE c.request_id = r.id) AS history
            FROM repair_requests r
            JOIN clinics ON clinics.location_id = r.clinic_id
            LEFT JOIN repair_request_contacts contact ON contact.request_id = r.id
            WHERE {condition}
            ORDER BY r.id
            """,
            (value,),
        )
        return [ClinicRepairRequest(**row) for row in rows]


class RepairRequestRepository(RepairRequestReader):
    """The same drawer, open for saving. Only a transaction gives you one."""

    def add(self, request: RepairRequestInput, tracking_code: str, stage: Stage) -> int | None:
        """Saves a request, and its contact details in their own table. It gives back the
        number of the request, or nothing when this one was saved before.
        """
        row = self._connection.execute(
            """
            INSERT INTO repair_requests (submission_id, tracking_code, clinic_id, zipcode, item, problem,
                already_tried, brand, model, year_bought, photos_allowed, stage)
            VALUES (%(submission_id)s, %(tracking_code)s, %(clinic_id)s, %(zipcode)s, %(item)s, %(problem)s,
                %(already_tried)s, %(brand)s, %(model)s, %(year_bought)s, %(photos_allowed)s, %(stage)s)
            ON CONFLICT (submission_id) DO NOTHING
            RETURNING id
            """,
            {**request.model_dump(), "tracking_code": tracking_code, "stage": stage.value},
        ).fetchone()
        if row is None:
            return None
        self._connection.execute(
            "INSERT INTO repair_request_contacts (request_id, name, email, phone) VALUES (%s, %s, %s, %s)",
            (row["id"], request.name, request.email, request.phone),
        )
        return row["id"]

    def tracking_code_of(self, submission_id: UUID) -> str:
        """Gives the tracking code of a request that was saved before."""
        return self._connection.execute(
            "SELECT tracking_code FROM repair_requests WHERE submission_id = %s", (submission_id,)
        ).fetchone()["tracking_code"]

    def lock(self, tracking_code: str, clinic_id: str | None) -> LockedRequest | None:
        """Finds a request and holds on to it. Someone else who wants to change it has to
        wait, so two volunteers cannot undo each other's work.
        """
        row = self._connection.execute(
            """
            SELECT id, stage FROM repair_requests
            WHERE tracking_code = %(code)s AND (%(clinic)s::text IS NULL OR clinic_id = %(clinic)s)
            FOR UPDATE
            """,
            {"code": tracking_code, "clinic": clinic_id},
        ).fetchone()
        return LockedRequest(row["id"], Stage(row["stage"])) if row else None

    def save_stage(self, request_id: int, change: StageChangeInput) -> None:
        """Saves the new stage. Leaving out the appointment keeps the one that was planned."""
        self._connection.execute(
            """
            UPDATE repair_requests
            SET stage = %(stage)s,
                appointment_at = COALESCE(%(appointment_at)s, appointment_at),
                weight_lb = %(weight_lb)s
            WHERE id = %(id)s
            """,
            {**change.model_dump(), "stage": change.stage.value, "id": request_id},
        )

    def add_change(self, request_id: int, stage: Stage, changed_by: ChangedBy, note: str | None) -> None:
        """Adds a line to the history. Lines are only ever added."""
        self._connection.execute(
            "INSERT INTO repair_request_changes (request_id, stage, changed_by, note)"
            " VALUES (%s, %s, %s, %s)",
            (request_id, stage.value, changed_by.value, note),
        )

    def delete_contact(self, request_id: int) -> None:
        """Deletes the name, email address, and phone number of one request."""
        self._connection.execute(
            "DELETE FROM repair_request_contacts WHERE request_id = %s", (request_id,)
        )

    def delete_contacts_older_than(self, days: int) -> None:
        """Deletes the contact details of every request older than this."""
        self._connection.execute(
            "DELETE FROM repair_request_contacts WHERE created_at < now() - make_interval(days => %s)",
            (days,),
        )
