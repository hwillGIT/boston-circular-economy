/**
 * @fileoverview visitMemory.ts
 *
 * Remembers which places a visitor contacted, so we can ask how it went when they come back,
 * and ask only once.
 */

import type { LocationId } from '../lib/types';

/** What we remember about a place: the visitor contacted it, or already told us how it went. */
type VisitState = 'contacted' | 'reported';

/** The label we file a place under in the browser. */
const keyFor = (id: LocationId) => `boston-repair-visit:${id}`;

/** Makes a note about a place. If the browser refuses, the question shows up on this page only. */
export function rememberVisit(id: LocationId, state: VisitState): void {
  try {
    window.sessionStorage.setItem(keyFor(id), state);
  } catch {
    // The browser refused. The question then shows up on this page only.
  }
}

/** Reads the note about a place. Anything unexpected counts as no note. */
export function readVisit(id: LocationId): VisitState | undefined {
  try {
    const stored = window.sessionStorage.getItem(keyFor(id));
    return stored === 'contacted' || stored === 'reported' ? stored : undefined;
  } catch {
    return undefined;
  }
}
