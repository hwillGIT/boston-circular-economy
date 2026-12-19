/**
 * Exports the TanStack Query `QueryClient` with the default options for the queries of `api/`.
 *
 * Both defaults apply to a query that sets no value of its own. `searchQueryOptions` sets its own
 * `staleTime`, and the resolved value for that query is 600 000 ms.
 */

import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './client'

/**
 * Sets the defaults below for every query of the client.
 *
 * - `staleTime`: 60 000 ms. Fetched data stays fresh for 60 seconds.
 * - `retry`: a function. `retry(failureCount, error)` is true when `failureCount` is below 1 and
 *   `error` is not an `ApiError` with a `status` below 500.
 *
 * The first failure has `failureCount` 0, so a query runs at most twice. A second failure
 * rejects at once. An `ApiError` with status 500 or more retries, and so does an error that is
 * not an `ApiError`, such as a rejection of `fetch`.
 *
 * @example
 * // Run with a stub `fetch` and a `QueryObserver` on `searchQueryOptions`:
 * // 404 with {"detail":"x"}: 1 request, status 'error', ApiError 404.
 * // 503 with {"detail":"Location data is not available yet."}: 2 requests, about 1 s apart, then
 * //   status 'error', ApiError 503.
 * // retry(0, new ApiError(404, {})); // false
 * // retry(0, new ApiError(500, {})); // true
 * // retry(0, new TypeError('Failed to fetch')); // true
 * // retry(1, new ApiError(500, {})); // false
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      // Only the first failure retries. A status below 500 is a client error, which the same
      // request repeats, so that error rejects at once.
      retry: (failureCount, error) =>
        failureCount < 1 && !(error instanceof ApiError && error.status < 500),
    },
  },
})
