/** Saves a visit with its persona, and reads how often the site is used. Neither names a person. */

import type { components } from '../../api/schema';
import { API_BASE, fetchJSON } from './client';

type Schemas = components['schemas'];

export type Persona = Schemas['Persona'];
export type PersonaVisitInput = Schemas['PersonaVisitInput'];
export type Choice = Schemas['Choice'];
export type Engagement = Schemas['Engagement'];
export type UsageTotals = Schemas['UsageTotals'];

/** `keepalive` lets the request finish when the visitor follows a link away from the site. */
export const savePersonaVisit = (visit: PersonaVisitInput) =>
  fetchJSON<void>(`${API_BASE}/persona-visits`, {
    method: 'POST',
    body: JSON.stringify(visit),
    keepalive: true,
  });

export const getUsageTotals = () => fetchJSON<UsageTotals>(`${API_BASE}/persona-visits/totals`);
