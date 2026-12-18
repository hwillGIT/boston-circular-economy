# Data pipeline

This guide states how source data becomes the location file that the server reads, what each step saves, and what remains after a failure. It describes the code on this branch. [`etl/README.md`](../etl/README.md) explains how to add a source, and the merge rules live in [`merge_processor.py`](../etl/src/etl/merge_processor.py) and [`field_merge.py`](../etl/src/etl/field_merge.py).

## What does the pipeline do?

Two jobs run one after the other. Nothing starts them on a schedule, and no workflow in the repository runs them.

| Job | Command | Reads | Writes |
| --- | --- | --- | --- |
| [`scrape_to_local.py`](../etl/src/etl/jobs/scrape_to_local.py) | `uv run scrape-to-local` | Source services | `snapshots/<source>_snapshot.json` and `snapshots/service_claims.json` |
| [`merge_process_to_local.py`](../etl/src/etl/jobs/merge_process_to_local.py) | `uv run merge-process-to-local` | Both snapshot files and `output/location_provenance.json` | `output/location_provenance.json` and `output/locations.json` |

Both jobs use the directory in `ETL_DATA_DIR`, or `data` when the variable is unset. The server reads `output/locations.json` from the same directory.

## Which sources exist?

| Source | Queries | Fetch | Normalize |
| --- | --- | --- | --- |
| OpenStreetMap | 7, in [`item_queries/`](../etl/src/etl/sources/openstreetmap/item_queries/) and [`org_queries.py`](../etl/src/etl/sources/openstreetmap/org_queries.py) | Posts each query to the Overpass API. The default box runs from latitude 42.2 to 42.5 and longitude -71.2 to -70.9. | `normalize` has no body and returns `None`. |
| Google Places | 0, in [`queries.py`](../etl/src/etl/sources/google_places/queries.py) | `fetch` has no body and returns `None`. | `normalize` has no body. |

The scrape job loops over the query list of each source. The Google list is empty, so that loop does nothing. The OpenStreetMap loop fetches a query, calls the normalizer, and passes the result to the data store.

The normalizer returns `None`, and the snapshot writer cannot read `None` as a list. A run of the job with a stand-in fetch for the first query raised `TypeError: Value after * must be an iterable, not NoneType`. No file existed afterward. So the scrape job cannot save a snapshot on this branch. The merge job then stops, because the Google snapshot file does not exist.

The fetch retries up to three attempts on the HTTP statuses 429, 502, 503, and 504. It waits 5 seconds and then 10 seconds between attempts. Any other non-200 status raises `OverpassError`.

## How does the data move?

1. **Fetch.** A querier returns raw records for one query.
2. **Normalize.** A normalizer maps each raw record to a `NormalizedLocation`. [Domain and schema](domain-and-schema.md) lists the fields.
3. **Snapshot.** The data store reads the saved snapshot. It replaces any record with the same `data_source_id`, adds the new records, and writes the whole file. It never deletes a record.
4. **Claims.** The job writes one `ServiceClaim` for each location and each service that the query offers. A claim already saved is kept once.
5. **Merge.** The merge job groups records from different sources that are within 150 meters and match by phone, address, or name. It builds one `Location` for each group.
6. **Ids.** A new location gets a random UUID. A location that has the same source records as a saved one takes the saved id.
7. **Output.** The job writes the provenance file and then the locations file.

The `services` of a `Location` come from the normalizer through the merge. No job and no route reads the claims file. Only the data store and its tests read it.

## What remains after a failure?

Each row was checked by running the job code against fictional records in a temporary directory, with a stand-in for the network.

| Failure | What remains saved | What a second run does |
| --- | --- | --- |
| A fetch fails on query 3 of 7. | The snapshot and the claims of queries 1 and 2. Nothing from query 3 on. | Runs all queries again from query 1. A record with a known `data_source_id` is replaced, a new one is added, and a claim already saved is skipped. |
| A query stops returning a record. | The record stays in the snapshot. | Keeps the record. Nothing removes it. |
| A snapshot file does not parse as JSON. | The file is unchanged. The write raises `JSONDecodeError`. | Fails the same way until someone repairs or deletes the file. |
| The merge job fails after the provenance write and before the locations write. | New provenance, old locations. In a run the two files held 10 and 9 records, and their ids differed. | Reads the new provenance, reuses its ids, and writes a locations file that agrees with it. |
| A source snapshot file is missing at merge time. | Nothing is written. The job raises `FileNotFoundError`. | Fails the same way until both snapshot files exist. |

The data store opens a file for writing and then writes the text. No temporary file and no rename protect the old content. A process that stops during a write can leave a short or empty file. This was read from the code and not run.

## When does a location keep its id?

A location keeps its id only when the set of source records behind it is identical to a saved set. In a run, a Google record `g1` kept its id across two merges. Then an OpenStreetMap record `o1` matched it. The merged location got a new id, because `{google: g1}` is not equal to `{google: g1, openstreetmap: o1}`.

[`resolve_id.py`](../etl/src/etl/resolve_id.py) pairs the new locations and the new provenance by position, so both lists must be in the same order. `merge` builds both lists in one pass, one entry for each group.

## What was not checked?

- A live Overpass request. The runs used a stand-in for the fetch.
- A write that stops in the middle of the file. The text above states what the code does.
- Two jobs that run at the same time. The data store has no lock, and [Data and API](data-and-api.md) states the consequence.
