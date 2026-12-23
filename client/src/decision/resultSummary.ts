/**
 * @fileoverview resultSummary.ts
 *
 * Writes the short lines around a list of results: what was searched for, and how much was
 * found.
 */

import type { JourneyState } from './journeyState';

/**
 * Repeats the visitor's answers in one line, such as "Shoes. Repair. Free first. Near 02118. Up
 * to 3 miles."
 *
 * People open several tabs and come back later. This line reminds them what they were looking
 * at.
 */
export function resultSummaryLine(journey: JourneyState): string {
  // The items come first.
  const parts: string[] = [];
  const items = journey.items.map((item) => item.type).join(', ');
  if (items) parts.push(items);
  // Then what to do with them. Without a goal, that is "Repair".
  const goalWord =
    journey.goal === 'reuse'
      ? 'Reuse'
      : journey.goal === 'recycle'
        ? 'Recycle'
        : journey.goal === 'circular'
          ? 'Circular'
          : 'Repair';
  parts.push(goalWord);
  // Then what matters most.
  if (journey.priority === 'money') parts.push('Free first');
  if (journey.priority === 'time') parts.push('Soonest first');
  // Then the place.
  const place = journey.locationInput.trim();
  if (place) parts.push(`Near ${place}`);
  // Then the distance. One mile is "mile", and everything else is "miles".
  if (journey.willingDistance !== undefined) {
    parts.push(
      `Up to ${journey.willingDistance} ${journey.willingDistance === 1 ? 'mile' : 'miles'}`,
    );
  }
  // Put it together, with a period after each part.
  return parts.join('. ') + '.';
}

/** The numbers behind "Showing the first 20 of 85". */
export interface SearchCounts {
  /** How many places are on the screen. */
  shown: number;
  /** How many are left after the visitor's filter on cost. */
  listed: number;
  /** How many the server sent. */
  loaded: number;
  /** How many the server has. */
  total: number;
  /** How many fit on one page. */
  pageSize: number;
}

/**
 * Writes that sentence, and nothing at all when everything is already on the screen.
 *
 * When the server has more than it sent, the sentence says so. A visitor should know that the
 * list is not complete.
 */
export function searchCountSentence(counts: SearchCounts): string {
  const { shown, listed, loaded, total, pageSize } = counts;
  const partial = total > loaded;
  if (listed === 0 || (!partial && listed <= pageSize)) return '';
  const lead = shown < listed ? `Showing the first ${shown} of ${listed}` : `Showing all ${listed}`;
  return partial
    ? `${lead} providers from the first ${loaded} of ${total} matching listings.`
    : `${lead} matching providers.`;
}
