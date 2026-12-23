/**
 * @fileoverview registrations.ts
 *
 * Signs a visitor up with one place, using their name and a way to reach them. The place then
 * confirms by phone. Our server cannot take these yet, and the screen says so.
 */

import type { LocationId } from '../types';
import { API_BASE, fetchJSON } from './client';

/** A sign-up that has been saved, with its number and the time it arrived. */
export interface Registration {
  id: number;
  location_id: LocationId;
  name: string;
  contact: string;
  created_at: string;
}

/** What the visitor fills in: which place, their name, and a phone number or email address. */
export interface CreateRegistrationInput {
  location_id: LocationId;
  name: string;
  contact: string;
}

/** Sends one sign-up and gives back the saved version. */
export async function createRegistration(input: CreateRegistrationInput): Promise<Registration> {
  const raw = await fetchJSON<{ data: Registration }>(`${API_BASE}/registrations`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return raw.data;
}
