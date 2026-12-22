# Architecture

This guide states how the client and the server divide the work and where the journey is stored. It also covers routing, the map, and what does not work. It describes the code. Source files hold the contracts, and this guide links to them.

## How do the client and the server divide the work?

The client is a React site built with Vite. It calls a REST API under `/api/v1`. The server is a FastAPI application. The ETL (extract, transform, load) jobs write the location file that the server reads.

| Part | What it does | Source |
| --- | --- | --- |
| Client | Renders every page. Keeps the journey in the browser. Calls the API for providers, feedback, registrations, and activities. | [`client/src/`](../client/src/) |
| Server | Serves three routes: `GET /api/v1/ping`, `GET /api/v1/search`, and `POST /api/v1/feedback`. | [`router.py`](../server/src/api/public/router.py) |
| ETL | Fetches source data and writes the location file. It runs as its own `uv run` jobs, apart from the server. | [`etl/`](../etl/) |
| Shared models | Define the location fields that the ETL and the server both use. | [`domain.py`](../packages/contracts/src/contracts/domain.py) |

`GET /api/v1/search` reads `locations.json` from the directory in `ETL_DATA_DIR` on every request. It answers 503 when the file does not exist. [Data and API](data-and-api.md) lists each call.

## Which API code does the client use?

The client has two API layers.

| Layer | Location | Base address | Used by |
| --- | --- | --- | --- |
| `fetchJSON` wrapper | [`client/src/lib/api/`](../client/src/lib/api/) | `VITE_API_URL`, or `/api/v1` | |
| `openapi-fetch` client | [`client/src/api/`](../client/src/api/) | `VITE_API_BASE_URL`, or the same origin | — |

The `openapi-fetch` client follows the server schema in [`schema.d.ts`](../client/src/api/schema.d.ts).

## Where does the journey live, the URL or `sessionStorage`?

The journey is the set of answers a visitor gives in the decision steps. Two files handle it. [`journeyState.ts`](../client/src/decision/journeyState.ts) stores it in `sessionStorage` under the key `boston-repair-journey`. [`journeySearchParams.ts`](../client/src/decision/journeySearchParams.ts) converts it to and from URL parameters.

The URL is the form a visitor can share. Storage belongs to one browser tab and ends with the tab.

Each decision route and `/results` run `hydrateJourneyFromSearch` in `beforeLoad`, before the page renders. A valid URL value replaces the stored value for that field. A missing or invalid URL value leaves the stored value alone, with one exception for `items`, stated in [`journeySearchParams.ts`](../client/src/decision/journeySearchParams.ts). Each field is decided on its own.

| Field | URL parameter | A URL value is valid when | Stored value is kept when |
| --- | --- | --- | --- |
| `goal` | `goal` | `repair`, `reuse`, `circular`, or `recycle` | It is one of the same four values. |
| `condition` | `condition` | `working` or `broken` | It is one of the same two values. |
| `intent` | `intent` | `keep` or `pass-on` | It is one of the same two values. |
| `repairMode` | `repairMode` | `event` or `shop` | It is one of the same two values. |
| `items` | `items` | A comma-separated list with at least one known slug | Each item has `id`, `type`, `brand`, and `model` as strings. |
| `priority` | `priority` | `money` or `time` | It is one of the same two values. |
| `travelMode` | `travelMode` | `walk`, `transit`, `bike`, or `drive` | It is one of the same four values. |
| `locationInput` | `location` | Text with a non-space character, cut to 100 characters | It is a string, cut to 100 characters. |
| `willingDistance` | `distance` | The integer 1, 3, 5, 10, or 20 | It is one of the same five numbers. |

Four details follow from the code.

- A list with no known slug leaves the stored list alone, with the exception stated in [`journeySearchParams.ts`](../client/src/decision/journeySearchParams.ts).
- A URL item takes the stored `brand` and `model` of the same type, because the URL holds types only.
- The router turns a value such as `distance=5` into a number. The parser accepts the number and the string.
- The state reader drops a stored value that fails its check. A damaged `sessionStorage` entry reads as an empty journey.

Navigation writes the journey back to the URL with `searchParamsFromJourney`. It leaves out empty fields. It skips an item type that has no slug, with one exception stated in [`journeySearchParams.ts`](../client/src/decision/journeySearchParams.ts).

Three pages sit outside this rule. `/search` reads its own four parameters through [`searchParams.ts`](../client/src/decision/searchParams.ts). `/decide/service-type` keeps its choice in component state. `/decide/join` is the third page outside this rule.

Other browser storage in the client:

| Key | Store | Written by |
| --- | --- | --- |
| `results-shown-count`, `results-scroll-y` | `sessionStorage` | [`pages/results.tsx`](../client/src/pages/results.tsx), to restore the list after a visit to a provider page. |
| The key a page passes as `restoreScrollKey` | `sessionStorage` | Read and cleared by [`DecisionLayout.tsx`](../client/src/decision/DecisionLayout.tsx). The `/results` page passes `results-scroll-y`. |
| `boston-repair-registration:<provider>:<number>` | `sessionStorage` | [`lib/registrationStore.ts`](../client/src/lib/registrationStore.ts), for the confirmation and repair-form pages. A record holds the name, contact, and provider page context. A record whose write fails stays in memory until the page reloads. |
| `bce_token` | `localStorage` | Read by `fetchJSON` and sent as a bearer token. |
| `bce_eco_streak` | `localStorage` | [`lib/streaks.ts`](../client/src/lib/streaks.ts), through `recordActivity`. |

## How does routing work?

Routes are files under [`client/src/pages/`](../client/src/pages/). TanStack Router builds [`routeTree.gen.ts`](../client/src/routeTree.gen.ts) from them. The site builds for GitHub Pages, so the router mounts at `/boston-circular-economy`. Route paths in the code leave that prefix out.

[`main.tsx`](../client/src/main.tsx) rewrites a hash link such as `/#/search?...` to the plain path before the router starts.

The build copies `index.html` to `404.html`, so a reload or a shared link loads the app at every route path. [`vite.config.ts`](../client/vite.config.ts) states the contract.

The decision journey runs in this order:

1. `/decision/goal`, `/decision/items`, `/decision/recommendation`, `/decision/preferences`, `/decision/travel`.
2. The travel step opens `/results`, which reads the whole journey. The `/results` URL holds the journey, so a shared link opens the same list. A link carries item types and the ZIP code or city, and leaves out brand and model. When the browser rejects the write of a link's answers, `/results` shows a message and no list. `/results` sends a visitor to the first incomplete step when an answer is missing.

`/search` opens from a link that carries its four search parameters. After a registration from such a link, `/confirmation` and `/repair-form` keep those parameters, and the back actions return to that search.

Each registration record holds the context of its provider page: the search link, the journey, or the listing alone. `/confirmation` and `/repair-form` read that context, so a later journey leaves them unchanged. A journey context sends Back to results to its own journey, which replaces the stored answers. It also fills the item fields of `/repair-form`. After a registration from a listing alone, `/confirmation` offers Back to start in place of Back to results. A `/repair-form` link that names a registration absent from the tab starts with empty item fields.

`/options/$optionId` shows one provider. A `/search` link filters it by the search params, and a complete journey filters it by the journey. With neither, the page shows the provider with no item filter. [`providerDetail.ts`](../client/src/decision/providerDetail.ts) states the rule.

The `/decide` routes form a second entry path. `/decide` shows the goal step and continues to `/decide/service-type`.

## How does the map render?

A page renders [`MapView`](../client/src/components/MapView.tsx). `MapView` calls the `MapFacade` module, and the facade holds one provider at a time.

- [`MapProviderFactory.ts`](../client/src/lib/map/MapProviderFactory.ts) creates the provider. The only name it knows is `maplibre`. Any other name throws.
- [`MapLibreProvider.ts`](../client/src/lib/map/MapLibreProvider.ts) throws when the browser has no WebGL2 context. [`webglSupport.ts`](../client/src/lib/map/webglSupport.ts) makes that check.
- [`mapStyle.ts`](../client/src/lib/map/mapStyle.ts) holds the one tile style address and the attribution text.
- [`mapGeojson.ts`](../client/src/lib/map/mapGeojson.ts) is the one place that turns `lat` and `lon` into GeoJSON `[lon, lat]`. It leaves out a result with non-finite coordinates or `(0, 0)`.

`MapView` shows one of six states: loading, ready, tile-failed, failed, webgl-failed, and empty. [`mapAriaLabel.ts`](../client/src/lib/map/mapAriaLabel.ts) builds the announcement for the map region. [`tileStatus.ts`](../client/src/lib/map/tileStatus.ts) decides between ready and tile-failed. A failed map call reports to a handler that `MapView` registers, and `MapView` then shows the failed state.

[`cameraMotion.ts`](../client/src/lib/map/cameraMotion.ts) sets a camera move to zero duration when the visitor prefers reduced motion or the style has not loaded. [`clusterActivation.ts`](../client/src/lib/map/clusterActivation.ts) decides what a cluster does when a visitor activates it.

Pages that show a map: `/explore`, `/results`, and `/search`. `/results` also shows a bottom sheet with three detents. [`sheetHeights.ts`](../client/src/components/sheetHeights.ts) sets their heights.

## Which action types exist, and where are they listed?

The action types are `repair`, `donate`, `swap`, `recycle`, `mend`, `refurbish`, and `compost`. That is seven types, written in four lists in two files.

| List | File | What it holds |
| --- | --- | --- |
| `CO2_PER_ACTION` | [`lib/co2.ts`](../client/src/lib/co2.ts) | Kilograms of CO2 for each type. |
| `CREDITS_PER_ACTION` | [`lib/co2.ts`](../client/src/lib/co2.ts) | Credits for each type. |
| `ACTION_CHIPS` | [`components/ActivityLogForm.tsx`](../client/src/components/ActivityLogForm.tsx) | The buttons the form offers. |
| `labels` | [`components/ActivityLogForm.tsx`](../client/src/components/ActivityLogForm.tsx) | The prompt the form shows for one chosen type. |

The four lists must agree, and only a reader keeps them in step. A type that is missing from a list behaves as follows.

| Missing from | Result |
| --- | --- |
| `CO2_PER_ACTION` | The preview adds 0 kg for that type. |
| `CREDITS_PER_ACTION` | The preview adds 0 credits for that type. |
| `ACTION_CHIPS` | The form leaves the type out of its buttons. |
| `labels` | The prompt reads `What did you do?` for that type. |

On [`/explore`](../client/src/pages/explore.tsx), a visitor who selects a location sees a Log This Activity button in `LocationDetail`, and the button opens the form. Submitting the form calls `logActivity`, which sends `POST /api/v1/activities`. The server answers that route with 404, so the form shows the error text and skips `recordActivity`. `/explore` also loads its locations from `GET /api/v1/locations?all=true`. The server answers that call with 404 as well, so on this server the page lists no location to select.

The comment in `co2.ts` that points to a server impact policy names a file that is not in this repository.

## What does not work?


| Limit | Evidence |
| --- | --- |
| The client calls eight routes beyond the three routes of the server: `/locations`, `/locations/{id}`, `/locations/nearby`, `/locations/geocode`, `/registrations`, `/activities`, `/activities/{id}`, and `/activities/stats`. | `server/src/main.py` mounts the public router, and that router has the three routes above. |
| `POST /api/v1/feedback` answers 501 to a valid body. The client sends `kind`, `category`, and `message`. The server requires `reaction`, so the client body gets 422. | [`router.py`](../server/src/api/public/router.py), [`schema.py`](../server/src/api/public/schema.py), and [`feedback.ts`](../client/src/lib/api/feedback.ts). |
| The client location type differs from the server `SearchResult`. | The client expects a numeric `id` and flat address fields. The server sends a string `id` and an `address` object. |
| Some comments name server files that are not in the repository, such as `server/src/index.ts` and `server/src/db/migrations.ts`. | `git ls-files server` omits both. |
| The server reads one JSON file as its whole data store and serves every caller alike. | [`router.py`](../server/src/api/public/router.py). |
| `npm run lint -w client` reports errors. | The errors are in `client/src` files outside the guides. |
