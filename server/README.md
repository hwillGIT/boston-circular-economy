# Entry Point for API
First install `uv`
On macOS / Linux:
```
# bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

On Windows
```
powershell
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```

Then launch the app
```
# Launch Python FastAPI
cd server
uv sync
uv run uvicorn main:app --app-dir src --reload
```

To try out through Swagger UI, go to `http://127.0.0.1:8000/docs`.

The API reads its local data directory from `ETL_DATA_DIR`, the same
environment variable used by the ETL jobs. If it is unset, the API uses
`data` relative to its working directory. Set `ETL_DATA_DIR` to the same
directory for both the API and ETL processes so they share the pipeline data.

## Database

PostgreSQL holds the places, the repair requests, the impact reports, and the personas. All SQL is in
`src/persistence/`: `schema.sql` defines the tables, and each kind of record has one repository. The
routes and the rules never touch the driver.

```
# from server/
docker compose up -d db
export DATABASE_URL=postgresql://postgres:dev@localhost:5432/postgres
uv run python scripts/set_up_database.py
ETL_DATA_DIR=../etl/data uv run python scripts/load_places.py
uv run python scripts/add_clinic.py LOCATION_ID "Clinic name"
```

- `load_places.py` uploads the places that the ETL wrote to files. Run it once to fill a new database,
  and again after each ETL run. Places keep their ids. A place that is missing from the files is no
  longer listed. The script refuses places from Google, and a file that is more than 20% shorter than
  the current list.
- `add_clinic.py` lets a place receive repair requests and prints the key its volunteers sign in with.
  `LOCATION_ID` is the place's `id` in `GET /api/v1/search`.

Each repair request and each change of stage leaves an event. This delivers them to whoever wants to act on
them, which today is the server's log:

```
uv run python scripts/deliver_events.py --watch
```

Without `--watch` it makes one round and stops, for a scheduled job. After you fixed the cause of events that
failed too often, run it with `--try-again`. The site works without it, and the events wait.

Without `DATABASE_URL`, search reads the ETL files directly, and everything else answers 503.

There is no user table. A persona is one set of preferences and responses, and visitors who answer
alike share it. A visit has a random id that the browser forgets when its tab closes, so a person who
comes back is a new visit. A visit keeps every answer in the order it was given, so a change of mind stays
visible. Visits never point to a repair request, because a request has a name.

[ARCHITECTURE.md](ARCHITECTURE.md) explains where new code goes, how to name it, and why.

To run the server tests, point `TEST_DATABASE_URL` at any PostgreSQL database. Each test makes its own
tables and drops them, so existing data is safe.
