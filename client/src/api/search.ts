/**
 * @fileoverview search.ts
 *
 * Knows how to ask the server for the list of places, for the pages that use the shared
 * notebook of answers in `queryClient.ts`.
 */

import { queryOptions } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

/**
 * One place as the server describes it: its name, address, services, opening hours, and contact
 * details.
 */
export type SearchResult = components['schemas']['SearchResult']

/**
 * The request for every place, ready to hand to a page.
 *
 * The list only changes when the data job runs, so an answer stays fresh for ten minutes. A
 * server with no places yet answers with an error, and the page can say so.
 */
export const searchQueryOptions = queryOptions({
  queryKey: ['search'],
  queryFn: async (): Promise<SearchResult[]> => {
    const response = await unwrap(api.GET('/api/v1/search'))
    return response.results ?? []
  },
  staleTime: 10 * 60_000,
})
