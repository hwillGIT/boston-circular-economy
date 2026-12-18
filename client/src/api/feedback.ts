/**
 * Feedback mutation for the server route `POST /api/v1/feedback`.
 *
 * `useSubmitFeedback` sends the request through `openapi-fetch`, with the request type generated in
 * `schema.d.ts`. It rejects with the `ApiError` of `api/client.ts`, which differs from the `ApiError`
 * of `lib/api/client.ts`. The feedback form calls `submitFeedback` in `lib/api/feedback.ts`
 * instead. That function goes through `fetchJSON` and sends the body `kind`, `category`, and
 * `message`.
 *
 * Users: no file in `client/src` calls the hook.
 *
 * URL: `api/client.ts` builds it as `VITE_API_BASE_URL` (or `''` when unset) followed by
 * `/api/v1/feedback`. The `lib/api` modules use `VITE_API_URL` instead.
 *
 * Server: the route is defined. `useSubmitFeedback` states what each answer gives the caller.
 */

import { useMutation } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

/**
 * The request body of `POST /api/v1/feedback`.
 *
 * - `reaction`: required, `'like'` or `'dislike'`.
 * - `message`: optional free text, a string or `null`.
 *
 * `schema.d.ts` is the one home for the fields. `npm run gen:api` regenerates it from the server
 * model `FeedbackInput`.
 *
 * Validity beyond the type: the server owns every check, and the hook sends the object as it is.
 * With this server, a `reaction` that is missing, is `'Like'`, or is any other value gets 422. A
 * `message` that is not a string or `null` gets 422, and so does a body that is not an object. A
 * `message` of 100000 characters and an extra property both pass validation and get 501.
 *
 * @example
 * const input: FeedbackInput = { reaction: 'like', message: 'Helpful map' };
 */
export type FeedbackInput = components['schemas']['FeedbackInput']

/**
 * Returns a mutation that sends one feedback `POST` for each call of `mutate` or `mutateAsync`.
 *
 * Provider: the hook must render under a `QueryClientProvider`. Without one, the render throws
 * `Error` with the message `No QueryClient set, use QueryClientProvider to set one`. No file in
 * `client/src` mounts that provider, and none imports the `queryClient` of `api/queryClient.ts`.
 *
 * Result: the `useMutation` result. Before the first call, `status` is `'idle'`, `data` is
 * `undefined`, and `error` is `null`. `mutateAsync(input)` returns a promise of the response body.
 * `mutate(input)` returns `undefined`, and a rejection shows in `status` and `error` only. The
 * status fields describe the call that started last.
 *
 * Request: one `POST` to `/api/v1/feedback`, with the header `Content-Type: application/json` and
 * the body `JSON.stringify(input)`. The request has no `Authorization` header. The table shows the
 * body text that was run.
 *
 * | Input | Body text |
 * | --- | --- |
 * | `{ reaction: 'like', message: undefined }` | `{"reaction":"like"}` |
 * | `{ reaction: 'dislike', message: null }` | `{"reaction":"dislike","message":null}` |
 * | `{ message: 'm', extra: 1, reaction: 'like' }` | `{"message":"m","extra":1,"reaction":"like"}` |
 * | `message: NaN` | `"message":null` |
 * | `message: new Date('2026-12-01T10:00:00Z')` | `"message":"2026-12-01T10:00:00.000Z"` |
 * | `null` | `null` |
 * | `undefined` | No body and no `Content-Type` header. The `POST` is still sent. |
 *
 * @returns With `mutateAsync`, a promise of the parsed JSON body of a response with status 200 to
 *   299, as it is: `{}` stays `{}`, and `null` stays `null`. A body that is empty, and a status of
 *   204, give `undefined`. The input is not mutated, and a frozen object is accepted.
 * @throws A promise rejection of `mutateAsync`, by cause.
 *   - 501 rejects with `ApiError`. `status` is 501. `message` is `Feedback submission is not
 *     implemented yet.` `body` is `{ detail: 'Feedback submission is not implemented yet.' }`.
 *   - 422 rejects with `ApiError`. `status` is 422. `message` is `Request failed with status 422`.
 *     `body` is the server `{ detail: [...] }` list, which names the field in `loc`.
 *   - Any other status outside 200 to 299 rejects with `ApiError`. `message` is `body.detail` when
 *     that is a string, else `Request failed with status <status>`. `body` is the parsed JSON, or
 *     the response text when the body is not JSON, which is `''` when empty. A body in the shape
 *     `{ error: { message } }` gets the second message, and the `body` keeps the shape.
 *   - A body that is not JSON, on a status from 200 to 299, rejects with `SyntaxError`. A `fetch`
 *     that rejects gives that error to the caller.
 *   - A circular value in `input`, or a `BigInt`, rejects with `TypeError` before `fetch` runs, so
 *     the call sends no request.
 * @remarks Failure residue: after a rejection, `status` is `'error'`, and `error`, `variables`, and
 *   `failureCount` (1) stay until the next call or `reset()`. A second call with the same input
 *   sends a second `POST` with the same body text. After a rejection by `fetch` or a `SyntaxError`,
 *   the caller cannot tell whether the server received the first request.
 *
 *   Retry: a mutation sends one request unless the `QueryClient` sets `defaultOptions.mutations.retry`.
 *   Both a plain `QueryClient` and the exported `queryClient` send one request for a 501. A client
 *   with `mutations: { retry: 1 }` sent two requests for a 501, and `failureCount` was 2. The
 *   `retry` function in `api/queryClient.ts` is under `queries` and does not apply.
 *
 *   Overlap: two calls at once send two `POST` requests, and the promises settle in the order of
 *   the responses. The status fields follow the call that started last: with call B started
 *   second and settled first, `variables` stayed B after call A settled.
 *
 * @example
 * // Stand-ins: the hook rendered with `react-dom/server` under a new `QueryClient`, and a mock
 * // `fetch` that answers 201 with {} as JSON. The base URL was `http://localhost`, because Node
 * // needs an absolute URL. `mutateAsync` is the function of that render.
 * await mutateAsync({ reaction: 'like', message: 'Helpful map' }); // {}
 * // The mock fetch received one Request:
 * // POST http://localhost/api/v1/feedback, header content-type: application/json,
 * // body '{"reaction":"like","message":"Helpful map"}'
 * // Mock fetch answers 501 with {"detail":"Feedback submission is not implemented yet."}:
 * // rejects with ApiError, status 501, message 'Feedback submission is not implemented yet.'
 */
export function useSubmitFeedback() {
  return useMutation({
    mutationFn: (feedback: FeedbackInput) =>
      unwrap(api.POST('/api/v1/feedback', { body: feedback })),
  })
}
