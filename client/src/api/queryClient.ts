/**
 * @fileoverview queryClient.ts
 *
 * Think of this file as the shared notebook for server answers. When two pages need the same
 * list, the second one reads the notebook instead of asking the server again.
 */

import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './client'

/**
 * The notebook itself, with two house rules for every page:
 *
 * - An answer counts as fresh for one minute, so moving between pages does not reload it.
 * - A failed request gets one more try, but only when trying again could help. A server that is
 *   down may recover. A request that the server calls wrong will be wrong the second time too.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      // Try once more, but only when the server had a problem. A mistake in the question (a
      // status below 500) would get the same answer again.
      retry: (failureCount, error) =>
        failureCount < 1 && !(error instanceof ApiError && error.status < 500),
    },
  },
})
