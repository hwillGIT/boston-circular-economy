"""Saves visits in the database, and counts them."""

from uuid import UUID

from personas.models import (
    AreaUsage,
    Choice,
    Engagement,
    Persona,
    PersonaUsage,
    PersonaVisitInput,
    QuestionUsage,
    Usage,
    UsageCounts,
)

from persistence.connection import Connection

# The columns of the `personas` table. They are the fields of `Persona`, so a new question
# only has to be added there and in the table.
ANSWERS = tuple(Persona.model_fields)


class PersonaReader:
    """The drawer with personas, their visits, and what each visit chose and did, open for counting."""

    def __init__(self, connection: Connection) -> None:
        """Shares the connection with the other drawers."""
        self._connection = connection

    def count_usage(self) -> UsageCounts:
        """Counts everything in one go: the total, each persona, and each ZIP code.

        `GROUPING SETS` is what makes that possible. It adds the same visits up in three
        ways, and each line that comes back says which of the three it belongs to.
        """
        rows = self._connection.execute(
            """
            WITH visits AS (
                SELECT persona_id, zipcode,
                    (SELECT count(*) FROM visit_outcomes WHERE visit_id = persona_visits.id) AS outcomes,
                    COALESCE(sum(times) FILTER (WHERE kind = 'search'), 0) AS searches,
                    COALESCE(sum(times) FILTER (WHERE kind = 'place_opened'), 0) AS places_opened,
                    COALESCE(sum(times) FILTER (WHERE kind IN ('call', 'directions', 'website')), 0)
                        AS contacts
                FROM persona_visits
                LEFT JOIN persona_engagements ON visit_id = persona_visits.id
                GROUP BY persona_visits.id
            ), counts AS (
                SELECT persona_id, zipcode,
                    GROUPING(persona_id) = 0 AS is_persona, GROUPING(zipcode) = 0 AS is_area,
                    count(*)::int AS visits,
                    COALESCE(sum(searches), 0)::int AS searches,
                    COALESCE(sum(places_opened), 0)::int AS places_opened,
                    COALESCE(sum(contacts), 0)::int AS contacts,
                    COALESCE(sum(outcomes), 0)::int AS outcomes_reported
                FROM visits GROUP BY GROUPING SETS ((), (persona_id), (zipcode))
            )
            SELECT counts.*, to_jsonb(personas) - 'id' AS persona
            FROM counts LEFT JOIN personas ON personas.id = persona_id
            """
        ).fetchall()
        total = next(row for row in rows if not row["is_persona"] and not row["is_area"])
        return UsageCounts(
            total=Usage(**total),
            personas=[PersonaUsage(**row) for row in rows if row["persona"]],
            areas=[AreaUsage(**row) for row in rows if row["zipcode"]],
            questions=self._count_questions(),
        )

    def _count_questions(self) -> list[QuestionUsage]:
        """Counts what happened at each question: how many answered it, how many changed
        their mind, and for how many it was the last thing they did.
        """
        rows = self._connection.execute(
            """
            WITH answers AS (
                SELECT visit_id, question, count(*) AS times,
                    max(position) = max(max(position)) OVER (PARTITION BY visit_id) AS is_last
                FROM persona_choices GROUP BY visit_id, question
            )
            SELECT question,
                count(*) AS answered,
                count(*) FILTER (WHERE times > 1) AS changed,
                count(*) FILTER (WHERE is_last AND NOT EXISTS (
                    SELECT FROM persona_engagements e
                    WHERE e.visit_id = answers.visit_id AND e.kind = 'search')) AS left_after
            FROM answers GROUP BY question ORDER BY question
            """
        )
        return [QuestionUsage(**row) for row in rows]


class PersonaRepository(PersonaReader):
    """The same drawer, open for saving. Only a transaction gives you one."""

    def save_visit(self, visit: PersonaVisitInput) -> None:
        """Saves a visit as it stands so far.

        The site sends the whole visit each time. Something that is already saved is
        updated, and something that is missing this time is kept. A message that got lost on
        the way does no harm.
        """
        answered = visit.persona is not None and visit.persona != Persona()
        self._connection.execute(
            """
            INSERT INTO persona_visits (id, persona_id, zipcode) VALUES (%s, %s, %s)
            ON CONFLICT (id) DO UPDATE SET
                persona_id = COALESCE(EXCLUDED.persona_id, persona_visits.persona_id),
                zipcode = COALESCE(EXCLUDED.zipcode, persona_visits.zipcode)
            """,
            (visit.visit_id, self._find_or_add(visit.persona) if answered else None, visit.zipcode),
        )
        self._save_choices(visit.visit_id, visit.choices)
        for engagement in visit.engagements:
            self._save_engagement(visit.visit_id, engagement)

    def _find_or_add(self, persona: Persona) -> int:
        """Gives the number of a persona, and adds the persona if it is new.

        The odd "update" sets the goal to what it was. Without it, PostgreSQL would give no
        number back for a persona we already have.
        """
        row = self._connection.execute(
            f"""
            INSERT INTO personas ({", ".join(ANSWERS)})
            VALUES ({", ".join(f"%({answer})s" for answer in ANSWERS)})
            ON CONFLICT ({", ".join(ANSWERS)}) DO UPDATE SET goal = EXCLUDED.goal
            RETURNING id
            """,
            persona.model_dump(mode="json"),
        ).fetchone()
        return row["id"]

    def _save_choices(self, visit_id: UUID, choices: list[Choice]) -> None:
        """Adds the answers that are not saved yet. An answer that is saved never changes."""
        with self._connection.cursor() as cursor:
            cursor.executemany(
                """
                INSERT INTO persona_choices (visit_id, position, question, answer)
                VALUES (%s, %s, %s, %s) ON CONFLICT DO NOTHING
                """,
                [
                    (visit_id, position, choice.question, choice.answer)
                    for position, choice in enumerate(choices, start=1)
                ],
            )

    def _save_engagement(self, visit_id: UUID, engagement: Engagement) -> None:
        """Saves something a visitor did. If it was about a place we do not know, it is left out."""
        self._connection.execute(
            """
            INSERT INTO persona_engagements (visit_id, kind, place_id, times)
            SELECT %(visit_id)s, %(kind)s, %(place_id)s, %(times)s
            WHERE %(place_id)s::text IS NULL OR EXISTS (SELECT FROM places WHERE id = %(place_id)s)
            ON CONFLICT (visit_id, kind, place_id) DO UPDATE
            SET times = GREATEST(persona_engagements.times, EXCLUDED.times)
            """,
            {"visit_id": visit_id, **engagement.model_dump()},
        )
