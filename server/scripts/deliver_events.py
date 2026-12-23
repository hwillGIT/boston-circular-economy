"""Delivers the events that are waiting, such as "a repair request arrived".

Without options it makes one round and stops, which suits a scheduled job. With `--watch` it
keeps going until you stop it. It is safe to run more than one of these.

From server/:

    uv run python scripts/deliver_events.py --watch
"""

import argparse
import logging
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import psycopg
from events.actions import deliver_waiting_events, try_given_up_events_again
from events.listeners import LISTENERS
from persistence.connection import DatabaseUnavailable
from persistence.database import open_database

# How long to rest between two rounds.
SECONDS_BETWEEN_ROUNDS = 10


def make_a_round(url: str) -> bool:
    """Delivers what is waiting, and says whether nothing had to be given up."""
    with open_database(url) as database:
        report = deliver_waiting_events(database, LISTENERS)
    if report.delivered or report.postponed or report.given_up:
        print(
            f"Delivered {report.delivered}, will try {report.postponed} again, "
            f"gave up on {report.given_up}."
        )
    return not report.given_up


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Deliver the events that are waiting.")
    parser.add_argument("--watch", action="store_true", help="keep going until stopped")
    parser.add_argument(
        "--try-again", action="store_true", help="first give failed events a fresh start"
    )
    arguments = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    url = os.environ["DATABASE_URL"]
    if arguments.try_again:
        with open_database(url) as database:
            print(f"Put {try_given_up_events_again(database)} events back.")
    while arguments.watch:
        try:
            make_a_round(url)
        except (DatabaseUnavailable, psycopg.OperationalError) as problem:
            # The events are safe in the database. Wait until it is back.
            logging.warning("The database does not answer (%s). Trying again.", type(problem).__name__)
        time.sleep(SECONDS_BETWEEN_ROUNDS)
    if not make_a_round(url):
        raise SystemExit("Some events failed too often. Fix the cause, then use --try-again.")
