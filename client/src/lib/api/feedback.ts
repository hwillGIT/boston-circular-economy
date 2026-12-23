/**
 * @fileoverview feedback.ts
 *
 * Sends a written report: "this listing is wrong" or "this page does not work".
 */

import type { LocationId } from '../types';
import { API_BASE, fetchJSON } from './client';

/** What the report is about: one place (`provider`), or the website itself (`tool`). */
export type FeedbackKind = 'provider' | 'tool';

/**
 * Everything a report can hold.
 *
 * - `kind`, `category`, `message`: what it is about, which sort of problem, and the visitor's
 *   own words.
 * - `location_id`: the place in question, for a report about a place.
 * - `source_page`: the page the visitor came from, which often explains the problem.
 * - `contact_email`: only when the visitor wants an answer.
 * - `request_id`: the reference number of a failed request, so a developer can look it up.
 */
export interface CreateFeedbackInput {
  kind: FeedbackKind;
  location_id?: LocationId;
  source_page?: string;
  category: string;
  message: string;
  contact_email?: string;
  request_id?: string;
}

/** The receipt for a report: its number, its kind, where it stands, and when it arrived. */
export interface FeedbackRecord {
  id: number;
  kind: FeedbackKind;
  status: string;
  created_at: string;
}

/** Sends one report and gives back the receipt. */
export async function submitFeedback(input: CreateFeedbackInput): Promise<FeedbackRecord> {
  const raw = await fetchJSON<{ data: FeedbackRecord }>(`${API_BASE}/feedback`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return raw.data;
}
