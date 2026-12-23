/**
 * @fileoverview feedback.ts
 *
 * Sends a visitor's thumbs up or thumbs down to the server.
 */

import { useMutation } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

/**
 * What the visitor sends: a `reaction` of "like" or "dislike", and a `message` if they wrote
 * one.
 *
 * The shape comes from the server's own code, so the two can never disagree.
 */
export type FeedbackInput = components['schemas']['FeedbackInput']

/**
 * Gives a page a "send feedback" action, along with whether it is still sending, done, or
 * failed.
 *
 * Each call sends one report and never repeats it on its own, because a second copy would count
 * the same opinion twice. The server does not store feedback yet and answers "not implemented",
 * which arrives here as an `ApiError`.
 */
export function useSubmitFeedback() {
  return useMutation({
    mutationFn: (feedback: FeedbackInput) =>
      unwrap(api.POST('/api/v1/feedback', { body: feedback })),
  })
}
