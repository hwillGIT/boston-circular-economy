# Domain and schema

This guide defines each project term one time, then lists the fields, units, and allowed values, and the facts that must stay true across files. It describes the code on this branch.

## What do the project terms mean?

| Term | Definition |
| --- | --- |
| Provider | A place where a visitor can repair, reuse, donate, or recycle an item. The data files call it a location. The client calls it a provider in the user interface and a location in the code. |
| Journey | The answers a visitor gives in the decision steps: goal, items, priority, travel mode, location, and willing distance. It also holds a repair mode, asked on `/decide/repair`, and a condition and an intent. No page asks for the condition and the intent today, and only a URL can set them. |
| Action type | One kind of action a person logs: `repair`, `donate`, `swap`, `recycle`, `mend`, `refurbish`, or `compost`. |
| Credit | A whole number of points that the log form previews for each action type. Nothing in the repository awards or stores credits. |
| Detent | One of the three heights of the results sheet: `peek`, `half`, or `full`. |
| Schema | The agreed data fields. The Python models in [`domain.py`](../packages/contracts/src/contracts/domain.py) are the schema for locations. |
| Seams | The four connection places of the system. The code does not name the four places today. See [What are the seams?](#what-are-the-seams). |

A goal is the visitor's wish: `repair`, `reuse`, `circular`, or `recycle`. A service activity is something a provider offers, such as `repair_free`. A goal and a service activity are different things.

## What are the seams?

"Seams" means the four connection places. The repository does not name them. The word appears in two comments in the client, and both use it for a place where a test can replace a part.

## What do the location fields mean?

[`domain.py`](../packages/contracts/src/contracts/domain.py) defines these models. The ETL, the server, and the data store all import them.

| Model | Field | Meaning and allowed values |
| --- | --- | --- |
| `Address` | `street`, `city`, `state`, `postcode` | Text, each one optional. No code checks the format. |
| `Contact` | `phone`, `email`, `website`, `social` | Text, each one optional. |
| `Availability` | `opening_hours` | Text such as the source reports it, optional. |
| `Availability` | `is_persistent` | A boolean. It defaults to `True`. |
| `Service` | `activity` | One of the ten values in the next table. |
| `Service` | `item_category` | One of `shoes`, `electronics`, `clothing`, `books`, `furniture`, `tools`. |
| `NormalizedLocation` | `data_source`, `data_source_id` | The source name and the record id inside that source. |
| `NormalizedLocation`, `Location` | `lat`, `lon` | Degrees, as floats. |
| `NormalizedLocation`, `Location` | `last_verified` | A date string or `None`. The merge compares the strings, so they must be ISO dates. |
| `Location` | `id` | A string. The merge creates a version 4 UUID for each new location. |
| `LocationProvenance` | `location_id`, `source_to_id` | The location id, and the source record id for each data source. |
| `ServiceClaim` | `data_source`, `data_source_id`, `activity`, `item_category` | One statement that one source record offers one service. |

The ten service activities describe what a visitor can do at a provider.

| Value | What a visitor does |
| --- | --- |
| `repair_free` | Repairs an item for no fee. |
| `repair_paid` | Repairs an item for a fee. |
| `donation_drop` | Drops off items. |
| `donation_pick` | Picks up free items. |
| `resale_buy` | Buys second-hand items. |
| `resale_sell` | Sells or consigns items. |
| `refill` | Refills an own container. |
| `borrowing` | Borrows items for free. |
| `renting` | Rents items for a fee. |
| `lending` | Lends items out through the provider. |

The two data sources are `google_places` and `openstreetmap`.

## What do the client fields mean?

| Name | Unit or values | Source |
| --- | --- | --- |
| `willingDistance` | Miles: 1, 3, 5, 10, or 20 | [`journeySearchParams.ts`](../client/src/decision/journeySearchParams.ts) |
| `radius` on `/search` | Miles, more than 0 and at most 50 | [`searchParams.ts`](../client/src/decision/searchParams.ts) |
| `radius_m` in `getNearbyLocations` | Meters, default 2000 | [`locations.ts`](../client/src/lib/api/locations.ts) |
| `distanceMiles` | Straight-line miles from the center of the search ZIP code | [`types.ts`](../client/src/lib/types.ts) |
| Service type on `/search` | `repair`, `reuse`, or `donate` | [`searchParams.ts`](../client/src/decision/searchParams.ts) |
| Item category on `/search` | The six values of `item_category`; optional | [`searchParams.ts`](../client/src/decision/searchParams.ts) |
| CO2 per action | Kilograms | [`co2.ts`](../client/src/lib/co2.ts) |
| Savings on a logged action | Dollars | [`ActivityLogForm.tsx`](../client/src/components/ActivityLogForm.tsx) |
| Sheet height | Pixels: `peek` is 144; `half` is 50 percent and `full` is 88 percent of the map area | [`sheetHeights.ts`](../client/src/components/sheetHeights.ts) |
| Cost kind | `free`, `paid`, `mixed`, or `unknown` | [`types.ts`](../client/src/lib/types.ts) |

Cost kind comes from the services of one provider. It is `free` when every service is free and `paid` when every service is paid. It is `mixed` when both appear. It is `unknown` when no service has a cost, or when any service has an unknown cost.

## What must stay true across files?

Each row names the files that hold copies of one fact. No code or test checks these rows unless the row says so.

| Fact | Files | What breaks when they differ |
| --- | --- | --- |
| The seven action types | `co2.ts` and `ActivityLogForm.tsx` | See the table in [Architecture](architecture.md#which-action-types-exist-and-where-are-they-listed). |
| The journey values for goal, priority, travel mode, condition, intent, repair mode, and distance | `journeyState.ts` and `journeySearchParams.ts` | A value that only the URL parser accepts is dropped when the state is stored. A value that only the stored check accepts is lost from the URL. |
| The six item types and their slugs | `ItemsStep.tsx` and `ITEM_TYPE_SLUGS` in `journeySearchParams.ts` | An item type with no slug is left out of the URL. |
| The six item categories | `domain.py` and `searchParams.ts` | The `/search` check rejects a category that is not in its list. |
| The ten service activities | `domain.py`, `REUSE_ACTIVITIES` and `SERVICE_TYPE_ACTIVITIES` in `resultRequestPlan.ts`, and `tierForActivity` in `types.ts` | An activity with no tier reads as cost unknown. |
| The activity `recycle` | `resultQueriesForGoal` in `resultRequestPlan.ts` | The client asks for `recycle`. The `Activity` enum has no such value, so no provider can carry it. |
| The location id | `domain.py` and `resolve_id.py` | A location keeps its id only while its set of source records stays identical. A location that gains a second source gets a new id. |
| The location file path | `LocalDataStore` and `ETL_DATA_DIR` | The server reads `output/locations.json`. The ETL jobs write it. Both must use the same directory. |

The journey reaches only four of the six item categories. `itemCategory` in `journeyState.ts` maps an item type to `electronics`, `clothing`, `tools`, `shoes`, or no category. No item type maps to `books` or `furniture`.
