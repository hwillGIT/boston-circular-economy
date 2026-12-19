/**
 * Exports the typed HTTP client for the FastAPI server, and the error that a failed response becomes.
 *
 * The module runs in this order:
 *
 * 1. `api` is created from the base URL and the `paths` type of `schema.d.ts`.
 * 2. `ApiError` holds the status and the parsed body of a failed response.
 * 3. `unwrap` turns the `{ data, error, response }` result of `api` into `data`, or into an `ApiError` rejection.
 *
 * `npm run gen:api` writes `openapi.json` from the server application, and `schema.d.ts` from `openapi.json`.
 */

import createClient from 'openapi-fetch'
import type { paths } from './schema'

/**
 * Calls the paths of `schema.d.ts` through `openapi-fetch`.
 *
 * Base URL: the Vite variable `import.meta.env.VITE_API_BASE_URL`, or `''` when that value is
 * `undefined`. The module reads it once, when it loads. One trailing `/` is removed from the base.
 *
 * The base `''` keeps each request on the page origin. During `npm run dev`, the Vite server
 * forwards `/api` to `http://127.0.0.1:8000`.
 *
 * Each call resolves to `{ data, error, response }` for every HTTP status. A rejection of `fetch`
 * rejects the call. The client takes `globalThis.fetch` when the module loads.
 *
 * @example
 * // Base `https://api.example.test/` and a stub `fetch` that answers 200 with {"results":[{"id":"a"}]}:
 * await unwrap(api.GET('/api/v1/search')); // { results: [ { id: 'a' } ] }
 * // The stub received: GET https://api.example.test/api/v1/search
 */
export const api = createClient<paths>({
  baseUrl: import.meta.env.VITE_API_BASE_URL ?? '',
})

/**
 * Signals a response with a status outside 200 to 299, as the rejection that `unwrap` throws.
 *
 * - `status`: the HTTP status of the response.
 * - `body`: the parsed JSON of the response, or the response text when the text is not JSON.
 *   The body is `undefined` for status 204 and for `Content-Length: 0`.
 * - `message`: `body.detail` when that is a string, else `Request failed with status <status>`.
 * - `name`: `'ApiError'`.
 *
 * @example
 * new ApiError(400, { detail: 'bad' }).message; // 'bad'
 * new ApiError(500, null).message; // 'Request failed with status 500'
 * new ApiError(400, { detail: [1] }).message; // 'Request failed with status 400'
 */
export class ApiError extends Error {
  readonly status: number
  readonly body: unknown

  constructor(status: number, body: unknown) {
    super(messageFrom(status, body))
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

// The server raises `HTTPException`, which FastAPI sends as {"detail": "..."}. A string `detail`
// is the message. A list `detail`, which a 422 carries, and every other body take the status text.
function messageFrom(status: number, body: unknown): string {
  if (body && typeof body === 'object' && 'detail' in body && typeof body.detail === 'string') {
    return body.detail
  }
  return `Request failed with status ${status}`
}

/**
 * Resolves with the `data` of a successful `api` call, and rejects with `ApiError` otherwise.
 *
 * `openapi-fetch` resolves with `{ error }` for a failed status, and TanStack Query enters its
 * error state on a rejection. This function converts the one into the other.
 *
 * Steps:
 *
 * 1. Await the call. A rejection of the call, such as a failed `fetch`, passes through.
 * 2. Test `response.ok`. A status outside 200 to 299 throws `ApiError(response.status, error)`.
 * 3. Return `data`, typed as `T`. The type is an assertion, and `data` is `undefined` for status 204.
 *
 * @param request - The promise that a method of `api` returns.
 * @returns The parsed JSON of the response. A body of `{}` gives `{}`, and `null` gives `null`.
 * @throws ApiError for a status outside 200 to 299.
 *
 * @example
 * // Stub `fetch` answers, base `https://api.example.test/`:
 * // 200 with {} resolves to {}. 204 resolves to undefined.
 * // 503 with {"detail":"Location data is not available yet."} rejects with ApiError,
 * //   status 503, message 'Location data is not available yet.'
 * // 404 with the text nope rejects with ApiError, status 404, body 'nope',
 * //   message 'Request failed with status 404'.
 */
export async function unwrap<T>(
  request: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await request
  if (!response.ok) {
    throw new ApiError(response.status, error)
  }
  return data as T
}
