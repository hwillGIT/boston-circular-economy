/** Reports how a visit went, and reads the totals of each ZIP code. Neither names a person. */

import type { components } from '../../api/schema';
import { API_BASE, fetchJSON } from './client';

type Schemas = components['schemas'];

export type VisitOutcome = Schemas['Outcome'];
export type AreaImpact = Schemas['AreaImpact'];
export type ImpactTotals = Schemas['ImpactTotals'];

export const reportVisitOutcome = (report: Schemas['OutcomeInput']) =>
  fetchJSON<void>(`${API_BASE}/visit-outcomes`, { method: 'POST', body: JSON.stringify(report) });

export const getAreaImpact = () => fetchJSON<ImpactTotals>(`${API_BASE}/impact`);
