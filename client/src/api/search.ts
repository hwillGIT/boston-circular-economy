/**
 * Defines the query for `GET /api/v1/search`.
 *
 * `searchQueryOptions` reads the endpoint through `api` and `unwrap` of `api/client.ts`. The
 * `SearchResult` type comes from `schema.d.ts`, which `npm run gen:api` generates from the server
 * model.
 */

import { queryOptions } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

/**
 * Describes one location in the `results` array of the `SearchResponse` of `GET /api/v1/search`.
 *
 * Fields: `id` (an opaque string), `name`, `lat`, `lon`, `address`, `services`, `contact`,
 * `availability`, and `last_verified` (optional, a string or `null`).
 */
export type SearchResult = components['schemas']['SearchResult']

/**
 * Loads every location of `GET /api/v1/search`, as TanStack Query options.
 *
 * - `queryKey`: `['search']`.
 * - `staleTime`: 600 000 ms (10 minutes), which overrides the 60 000 ms default of `queryClient`.
 *   The server reads the output of the extract, transform, load (ETL) pipeline on each request,
 *   so the data changes when the ETL runs.
 * - `queryFn`: sends `GET /api/v1/search` with no parameters, and the response lists every location.
 *
 * `queryFn` steps:
 *
 * 1. `unwrap` awaits the call and rejects with `ApiError` for a status outside 200 to 299. The
 *    server answers 503 until the ETL output exists.
 * 2. `response.results` is the array of locations.
 * 3. A response without `results` gives `[]`.
 *
 * @example
 * // Stub `fetch`, base `http://localhost`, `queryFn` called by hand:
 * // 200 with {"results":[{"id":"a"}]} resolves to [{"id":"a"}].
 * // 200 with {} resolves to []. 200 with {"results":[]} resolves to [].
 * // 503 with {"detail":"Location data is not available yet."} rejects with ApiError,
 * //   status 503, message 'Location data is not available yet.'
 * // The stub received: GET http://localhost/api/v1/search
 */
export const searchQueryOptions = queryOptions({
  queryKey: ['search'],
  queryFn: async (): Promise<SearchResult[]> => {
    const response = await unwrap(api.GET('/api/v1/search'))
    return response.results ?? []
  },
  staleTime: 10 * 60_000,
})
