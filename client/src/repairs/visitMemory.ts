/**
 * Remembers, in this tab, which places a visitor contacted and which visits they already reported.
 * The provider page then asks "Did it work out?" when the visitor comes back, and asks once.
 */

import type { LocationId } from '../lib/types';

type VisitState = 'contacted' | 'reported';

const keyFor = (id: LocationId) => `boston-repair-visit:${id}`;

export function rememberVisit(id: LocationId, state: VisitState): void {
  try {
    window.sessionStorage.setItem(keyFor(id), state);
  } catch {
    // Storage is blocked, so the question appears on this page view only.
  }
}

export function readVisit(id: LocationId): VisitState | undefined {
  try {
    const stored = window.sessionStorage.getItem(keyFor(id));
    return stored === 'contacted' || stored === 'reported' ? stored : undefined;
  } catch {
    return undefined;
  }
}
