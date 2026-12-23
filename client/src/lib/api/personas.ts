/**
 * @fileoverview personas.ts
 *
 * Tells the server how the site is being used, and reads the totals back.
 *
 * We never learn who a visitor is. We keep their persona, which is the set of answers they
 * gave.
 */

import type { components } from '../../api/schema';
import { API_BASE, fetchJSON } from './client';

/** Shapes that come straight from the server's code, so this file cannot drift away from it. */
type Schemas = components['schemas'];

/**
 * One set of preferences and answers, such as "repair, clothing, saving money, by public
 * transit". Visitors who answer alike share one.
 */
export type Persona = Schemas['Persona'];
/**
 * Everything we keep about one visit: its random number, its persona, its ZIP code, and what it
 * did.
 */
export type PersonaVisitInput = Schemas['PersonaVisitInput'];
/** One answer, exactly as it was given. Changing your mind adds a second one. */
export type Choice = Schemas['Choice'];
/**
 * Something the visitor did, such as opening a place or asking for directions, and how many
 * times.
 */
export type Engagement = Schemas['Engagement'];
/**
 * All visits added up: for everyone, for each persona, for each ZIP code, and for each
 * question.
 */
export type UsageTotals = Schemas['UsageTotals'];

/**
 * Sends the visit as it stands right now. Sending it again updates it.
 *
 * `keepalive` lets the message finish when the visitor leaves for another website. Without it,
 * the very click we want to count would be lost.
 */
export const savePersonaVisit = (visit: PersonaVisitInput) =>
  fetchJSON<void>(`${API_BASE}/persona-visits`, {
    method: 'POST',
    body: JSON.stringify(visit),
    keepalive: true,
  });

/** Reads the totals that the impact page shows. */
export const getUsageTotals = () => fetchJSON<UsageTotals>(`${API_BASE}/persona-visits/totals`);
