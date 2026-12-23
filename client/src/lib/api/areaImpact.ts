/**
 * @fileoverview areaImpact.ts
 *
 * Two questions about results: how did your visit go, and what has each neighborhood kept in
 * use? Neither one names a person.
 */

import type { components } from '../../api/schema';
import { API_BASE, fetchJSON } from './client';

/** Shapes that come straight from the server's code, so this file cannot drift away from it. */
type Schemas = components['schemas'];

/** How a visit ended: repaired, given away, or not worked out. */
export type VisitOutcome = Schemas['Outcome'];
/** What one ZIP code has earned: its repairs, gifts, points, credits, and badges. */
export type AreaImpact = Schemas['AreaImpact'];
/** The numbers for everyone together, plus a line for each ZIP code with enough reports to list. */
export type ImpactTotals = Schemas['ImpactTotals'];

/** Sends the visitor's answer to "Did it work out?". */
export const reportVisitOutcome = (report: Schemas['OutcomeInput']) =>
  fetchJSON<void>(`${API_BASE}/visit-outcomes`, { method: 'POST', body: JSON.stringify(report) });

/** Reads the totals for the whole city and for each ZIP code. */
export const getAreaImpact = () => fetchJSON<ImpactTotals>(`${API_BASE}/impact`);
