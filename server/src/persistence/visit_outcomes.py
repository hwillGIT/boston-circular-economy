from impact.models import AreaCount, Outcome, OutcomeInput
from repairs.stages import Stage

from persistence.connection import Connection


class VisitOutcomeRepository:
    def __init__(self, connection: Connection) -> None:
        self._connection = connection

    def save(self, report: OutcomeInput) -> None:
        self._connection.execute(
            """
            INSERT INTO visit_outcomes (visit_id, place_id, zipcode, outcome, weight_lb)
            VALUES ((SELECT id FROM persona_visits WHERE id = %(visit_id)s),
                    (SELECT id FROM places WHERE id = %(place_id)s),
                    %(zipcode)s, %(outcome)s, %(weight_lb)s)
            ON CONFLICT (visit_id, place_id) DO UPDATE SET (zipcode, outcome, weight_lb, reported_on)
                = (EXCLUDED.zipcode, EXCLUDED.outcome, EXCLUDED.weight_lb, EXCLUDED.reported_on)
            """,
            report.model_dump(),
        )

    def count_by_area(self) -> list[AreaCount]:
        rows = self._connection.execute(
            """
            WITH reports AS (
                SELECT zipcode, outcome, weight_lb FROM visit_outcomes
                UNION ALL
                SELECT zipcode,
                    CASE stage WHEN %(fixed)s THEN %(repaired)s ELSE %(unresolved)s END,
                    weight_lb
                FROM repair_requests WHERE stage IN (%(fixed)s, %(unfixable)s)
            )
            SELECT zipcode,
                count(*) FILTER (WHERE outcome = %(repaired)s) AS repaired,
                count(*) FILTER (WHERE outcome = %(donated)s) AS donated,
                count(*) FILTER (WHERE outcome = %(unresolved)s) AS unresolved,
                COALESCE(sum(weight_lb) FILTER (WHERE outcome <> %(unresolved)s), 0)::float AS weight_lb
            FROM reports GROUP BY zipcode ORDER BY zipcode
            """,
            {
                "fixed": Stage.RESOLVED_FIXED.value,
                "unfixable": Stage.RESOLVED_UNFIXABLE.value,
                **{outcome.value: outcome.value for outcome in Outcome},
            },
        )
        return [AreaCount(**row) for row in rows]
