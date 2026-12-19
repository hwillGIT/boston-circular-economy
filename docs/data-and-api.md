# Data and API

This guide lists the calls between the client and the server and what each call sends and returns. It also states how errors reach the page and what remains after a failure. It describes the code on this branch. The source files hold the exact fields, and this guide links to them.

## Which calls exist?

The server defines three routes. The client calls many more. Only the first two rows below match a defined server route. Only the first row returns data, and the second row answers 501.

| Client call | Request | Server route | Defined |
| --- | --- | --- | --- |
| `searchQueryOptions` in [`api/search.ts`](../client/src/api/search.ts) | `GET /api/v1/search` | [`search`](../server/src/api/public/router.py) | Yes |
| `useSubmitFeedback` in [`api/feedback.ts`](../client/src/api/feedback.ts) | `POST /api/v1/feedback` | [`submit_user_feedback`](../server/src/api/public/router.py) | Yes, but it answers 501 |
| `healthCheck` in [`lib/api/client.ts`](../client/src/lib/api/client.ts) | `GET /` | None | No |
| `getLocations`, `getAllLocations` in [`lib/api/locations.ts`](../client/src/lib/api/locations.ts) | `GET /locations` | None | No |
| `getLocation` | `GET /locations/{id}` | None | No |
| `getNearbyLocations` | `GET /locations/nearby` | None | No |
| `geocodeZip` | `GET /locations/geocode` | None | No |
| `submitFeedback` in [`lib/api/feedback.ts`](../client/src/lib/api/feedback.ts) | `POST /feedback` | Same path as the row above, with another body | Body mismatch |
| `createRegistration`, `listRegistrations` in [`lib/api/registrations.ts`](../client/src/lib/api/registrations.ts) | `POST /registrations`, `GET /registrations` | None | No |
| `getActivities`, `logActivity`, `deleteActivity`, `getImpactStats` in [`lib/api/activities.ts`](../client/src/lib/api/activities.ts) | `GET /activities`, `POST /activities`, `DELETE /activities/{id}`, `GET /activities/stats` | None | No |

The paths in the lower rows start with `VITE_API_URL`, or `/api/v1` when that variable is unset. The server also defines `GET /api/v1/ping`. `computeImpactStats` is local.

Every page and hook imports from `lib/api`. Nothing imports the `api/` folder. [Architecture](architecture.md) explains the two layers.

## What does the server send, and when?

| Route | Input | Output |
| --- | --- | --- |
| `GET /api/v1/ping` | None | 200 `{"message": "pong"}`. |
| `GET /api/v1/search` | None. Query parameters are ignored. | 200 with `{"results": [...]}` that holds every location in `locations.json`. 503 when the file does not exist. |
| `POST /api/v1/feedback` | `{"reaction": "like" \| "dislike", "message": string?}` | 501 for a valid body. 422 when `reaction` is missing or is another value. |

The result fields are `id`, `name`, `lat`, `lon`, `address`, `services`, `contact`, `availability`, and `last_verified`. [`schema.py`](../server/src/api/public/schema.py) defines them, and [Domain and schema](domain-and-schema.md) explains each one.

A corrupt `locations.json` raises `JSONDecodeError` inside the route. The route does not catch it.

The server answers every other path with 404, including `/` and `/api/v1/locations`.

## How does an error reach the page?

The `lib/api` wrapper `fetchJSON` throws an `ApiError` for any status outside 200 to 299. `ApiError` carries `status`, `code`, `message`, and `requestId`. [`client.ts`](../client/src/lib/api/client.ts) defines it. Other failures, such as a body that is not JSON or a failed `fetch`, are stated in `client.ts`.

`fetchJSON` expects a body shaped `{"error": {"code", "message", "requestId"}}`. The server sends `{"detail": ...}` instead. So `fetchJSON` sets `code` to `UNKNOWN`, and the message reads `API {status}: {statusText} — {body text}`. It reads `requestId` from the `X-Request-Id` response header. The server does not set that header.

The `openapi-fetch` layer throws its own `ApiError`, with `status` and `body`. Its message is the `detail` string, or `Request failed with status {status}`. Nothing uses that layer today.

Most pages show a fixed sentence and not the thrown message. Three places use the message. `/search` matches the text `not covered by the listings` in the message to show a ZIP-specific sentence, and no server code produces that text. `/feedback` shows the message when it is not empty and does not start with `API `. `ActivityLogForm` always shows the message. With this server, every error status gives a message that starts with `API `, so `/feedback` shows its fixed sentence and `ActivityLogForm` shows the `API {status}` text.

An `Error` that is not an `ApiError` follows the same `/feedback` rule.

`fetchJSON` reads a bearer token from `localStorage` under `bce_token` and sends it when present. The server checks no token. [`client.ts`](../client/src/lib/api/client.ts) states when it is sent and what happens when the read throws.

## What remains after a failure?

| Operation | After a failure |
| --- | --- |
| Any `GET` call | Nothing is written. The page shows its error state, and the journey in `sessionStorage` stays. [`locations.ts`](../client/src/lib/api/locations.ts) states what each caller page shows for its location calls. |
| `createRegistration` | The form shows an error and enables the button again. The page stays on the registration form. |
| `logActivity` in `ActivityLogForm` | The form shows the error. `recordActivity` runs after the call succeeds, so a failed call leaves the streak in `localStorage` as it was. If `recordActivity` throws, the form shows that error although `logActivity` had succeeded. [`activities.ts`](../client/src/lib/api/activities.ts) states what remains unknown to the form after a failed response. |
| `submitFeedback` in `/feedback` | The form shows the error line. |
| `useSubmitFeedback` | [`api/feedback.ts`](../client/src/api/feedback.ts) states the mutation state, what a second call sends, and the retry rule. |
| `GET /api/v1/search` | The server writes nothing. |
| ETL jobs | See [Data pipeline](data-pipeline.md). |

## What happens when calls overlap?

| Case | Behavior |
| --- | --- |
| A page starts a new fetch before the old one ends. | `/search`, `/results`, `/options/$optionId`, `/confirmation`, `/feedback`, and `/repair-form` set a `cancelled` flag in the effect cleanup. They ignore the late response. The old request still runs to the end. `/decide/join` does the same with a `live` flag, as [`locations.ts`](../client/src/lib/api/locations.ts) states. |
| The registration form submits twice. | The button is disabled while the call runs. Two `createRegistration` calls at once send two `POST` requests. |
| The feedback form submits twice. | The submit button is disabled while the call runs. Two `submitFeedback` calls at once send two `POST` requests. |
| Two `useSubmitFeedback` mutations run at once. | They send two `POST` requests, as [`api/feedback.ts`](../client/src/api/feedback.ts) states. |
| `ActivityLogForm` submits twice. | The submit button is disabled while the call runs. Two `logActivity` calls at once send two `POST` requests, as [`activities.ts`](../client/src/lib/api/activities.ts) states. |
| `useExploreLocations` loads again after a retry. | The hook does not cancel the earlier call. The last response to arrive sets the state. |
| Two browser tabs change the journey. | Each tab has its own `sessionStorage`, so neither sees the other. |
| The ETL writes `locations.json` while the server reads it. | The writer truncates the file and then writes it. A read in that gap fails to parse. No lock and no temporary file protect the read. |
| Two ETL runs write the same snapshot. | Each run reads, merges, and writes the file. The second write drops records that only the first run added. No lock coordinates them. |

The journey functions read and write `sessionStorage` in one synchronous step, so two calls in one tab cannot interleave.
