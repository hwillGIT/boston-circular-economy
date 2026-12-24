# Data and API

This guide lists the calls between the client and the server and what each call sends and returns. It also states how errors reach the page and what remains after a failure. It describes the code. The source files hold the exact fields, and this guide links to them.

## Which calls exist?

The server defines three routes. The client calls 9 more paths. Only the first two rows below match a defined server route. Only the first row returns data, and the second row answers 501.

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
| `createRegistration` in [`lib/api/registrations.ts`](../client/src/lib/api/registrations.ts) | `POST /registrations` | None | No |
| `getActivities`, `logActivity`, `deleteActivity`, `getImpactStats` in [`lib/api/activities.ts`](../client/src/lib/api/activities.ts) | `GET /activities`, `POST /activities`, `DELETE /activities/{id}`, `GET /activities/stats` | None | No |

The paths in the lower rows start with `VITE_API_URL`, or `/api/v1` when that variable is unset. The server also defines `GET /api/v1/ping`. `computeImpactStats` is local.

[Architecture](architecture.md) explains the two layers.

## What does the server send, and when?

| Route | Input | Output |
| --- | --- | --- |
| `GET /api/v1/ping` | None | 200 `{"message": "pong"}`. |
| `GET /api/v1/search` | None. Query parameters are ignored. | 200 with `{"results": [...]}` that holds every location in `locations.json`. 503 when the file does not exist. |
| `POST /api/v1/feedback` | `{"reaction": "like" \| "dislike", "message": string?}` | 501 for a valid body. 422 when `reaction` is missing or is another value. |

The result fields are `id`, `name`, `lat`, `lon`, `address`, `services`, `contact`, `availability`, and `last_verified`. [`schema.py`](../server/src/api/public/schema.py) defines them, and [Domain and schema](domain-and-schema.md) explains each one.

A corrupt `locations.json` raises `JSONDecodeError` inside the route, and the error propagates out of the route.

The server answers every other path with 404, including `/` and `/api/v1/locations`.

## How does an error reach the page?

The `lib/api` wrapper `fetchJSON` throws an `ApiError` for any status outside 200 to 299. `ApiError` carries `status`, `code`, `message`, and `requestId`. [`client.ts`](../client/src/lib/api/client.ts) defines it. Other failures, such as a body that is not JSON or a failed `fetch`, are stated in `client.ts`.

The server sends the same five parts with every error: `code`, `message`, `request_id`, `retryable`, and `details`. [`answers.py`](../server/src/api/answers.py) defines them. `fetchJSON` takes the `code`, the `request_id`, and the `details` from the body, and its own message reads `API {status}: {statusText} — {body text}`. Every answer also has the number of the request in the `X-Request-ID` header. A body without a `code`, such as the error page of another server, gets the code `UNKNOWN`.

The `openapi-fetch` layer throws its own `ApiError`, with `status` and `body`. Its message is the `message` of the server, or `Request failed with status {status}`.

Most pages show a fixed sentence and not the thrown message. `isServiceMissing` in [`lib/api/client.ts`](../client/src/lib/api/client.ts) accepts a 404, 405, or 501 without the client error body, except a 404 whose `message` is other than `Not Found`. `/explore`, `/results`, `/search`, the provider page, the registration form, `/feedback`, and `ActivityLogForm` then say that the server does not give the service. Three places use the thrown message. `/search` matches the text `not covered by the listings` to show a ZIP-specific sentence, and no server code produces that text. `/feedback` shows the message when it is not empty and does not start with `API `. It treats a 422 as a refused report form, which is what this server answers. `ActivityLogForm` shows the message for every other failure.

An `Error` that is not an `ApiError` follows the same `/feedback` rule.

`fetchJSON` reads a bearer token from `localStorage` under `bce_token` and sends it when present. The server ignores the token, so sending it protects nothing. [`client.ts`](../client/src/lib/api/client.ts) states when it is sent and what happens when the read throws.

## What remains after a failure?

| Operation | After a failure |
| --- | --- |
| Any `GET` call | The page shows its error state, and the journey in `sessionStorage` stays. |
| `createRegistration` | The form shows an error and enables the button again. The page stays on the registration form. |
| `logActivity` in `ActivityLogForm` | The form shows the error. `recordActivity` runs after the call succeeds, so a failed call leaves the streak in `localStorage` as it was. If `recordActivity` throws, the form shows that error although `logActivity` had succeeded. [`activities.ts`](../client/src/lib/api/activities.ts) states what remains unknown to the form after a failed response. |
| `submitFeedback` in `/feedback` | The form shows the error line. |
| `useSubmitFeedback` | |
| `GET /api/v1/search` | The server writes nothing. |
| ETL (extract, transform, load) jobs | See [Data pipeline](data-pipeline.md). |

## What happens when calls overlap?

| Case | Behavior |
| --- | --- |
| A page starts a new fetch before the old one ends. | |
| The registration form submits twice. | The button is disabled while the call runs. Two `createRegistration` calls at once send two `POST` requests. |
| The feedback form submits twice. | The submit button is disabled while the call runs. Two `submitFeedback` calls at once send two `POST` requests. |
| Two `useSubmitFeedback` mutations run at once. | They send two `POST` requests. |
| `ActivityLogForm` submits twice. | The submit button is disabled while the call runs. Two `logActivity` calls at once send two `POST` requests, as [`activities.ts`](../client/src/lib/api/activities.ts) states. |
| `useExploreLocations` loads again after a retry. | The earlier call keeps running. The last response to arrive sets the state. |
| Two browser tabs change the journey. | Each tab has its own `sessionStorage`, so each keeps its own journey. |
| The ETL writes `locations.json` while the server reads it. | The writer truncates the file and then writes it. A read in that gap fails to parse. The write happens in place. |
| Two ETL runs write the same snapshot. | Each run reads, merges, and writes the file. The second write drops records that only the first run added. Each run proceeds unaware of the other. |

The journey functions read and write `sessionStorage` in one synchronous step, so two calls in one tab cannot interleave.
