/**
 * @fileoverview client.ts
 *
 * Think of this file as the front desk for calls to our own server. Pages never dial the server
 * themselves. They ask here, and the desk knows the address, the kinds of requests the server
 * accepts, and how to tell a good answer from a failed one.
 *
 * The list of accepted requests is generated from the server's code by `npm run gen:api`, so a
 * typo in an address shows up while you are typing instead of in front of a visitor.
 */

import createClient from 'openapi-fetch'
import type { paths } from './schema'

/**
 * The ready-made caller for every address the server offers.
 *
 * It talks to the server named in the `VITE_API_BASE_URL` setting. Without that setting it uses
 * the site's own address, and during `npm run dev` Vite passes those calls to the server on
 * your computer.
 */
export const api = createClient<paths>({
  baseUrl: import.meta.env.VITE_API_BASE_URL ?? '',
})

/**
 * What a failed answer from the server turns into.
 *
 * A failed answer still arrives like any other, so it is easy to miss. Turning it into an error
 * means the code that asked cannot carry on as if it had worked.
 */
export class ApiError extends Error {
  /** The number the server sent, such as 404 for "not found". */
  readonly status: number
  /** Whatever the server said about the problem, kept as it came. */
  readonly body: unknown

  /** Keeps the details of the failure, and picks the sentence that people will read. */
  constructor(status: number, body: unknown) {
    super(messageFrom(status, body))
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

/**
 * Finds the most helpful sentence in a failed answer.
 *
 * Our server explains itself in a field called `message`. A server without our own answers uses one
 * called `detail`. When both are missing, or it is a list of form errors, this falls back to a plain
 * line with the status number.
 */
function messageFrom(status: number, body: unknown): string {
  if (body && typeof body === 'object') {
    if ('message' in body && typeof body.message === 'string') return body.message
    if ('detail' in body && typeof body.detail === 'string') return body.detail
  }
  return `Request failed with status ${status}`
}

/**
 * Opens the answer to a call: gives you the data, or throws an `ApiError` when the server said
 * no.
 *
 * The caller reports a failure politely, in a field that is easy to overlook. The data loader
 * on our pages only notices failures that are thrown, so this turns the first kind into the
 * second.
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
