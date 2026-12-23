/**
 * Keeps a record of this visit in this tab and sends it to the server: the persona, the ZIP code, and
 * what the visitor did. The id is a random number. It ends with the tab, so the next visit is new.
 */

import { savePersonaVisit, type Engagement, type Persona, type PersonaVisitInput } from '../lib/api';

const STORAGE_KEY = 'boston-persona-visit';
const MASSACHUSETTS_ZIP = /^0(1\d|2[0-7])\d{2}$/;

// Used when the browser blocks storage. The visit then ends when the page reloads.
let current: PersonaVisitInput | undefined;

function read(): PersonaVisitInput | undefined {
  try {
    const stored = window.sessionStorage.getItem(STORAGE_KEY);
    return stored ? (JSON.parse(stored) as PersonaVisitInput) : current;
  } catch {
    return current;
  }
}

/** Counting never gets in the way of the visitor, so a failure here stays silent. */
function save(visit: PersonaVisitInput): void {
  current = visit;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(visit));
  } catch {
    // `current` holds the visit.
  }
  void savePersonaVisit(visit).catch(() => undefined);
}

function addEngagement(
  visit: PersonaVisitInput,
  kind: Engagement['kind'],
  placeId?: string,
): PersonaVisitInput {
  const same = (done: Engagement) => done.kind === kind && done.place_id === placeId;
  const before = visit.engagements.find(same);
  return {
    ...visit,
    engagements: [
      ...visit.engagements.filter((done) => !same(done)),
      { kind, place_id: placeId, times: (before?.times ?? 0) + 1 },
    ],
  };
}

/** Counts the visit once, however many pages the visitor opens. */
export function startVisit(): void {
  if (!read() && 'randomUUID' in crypto) save({ visit_id: crypto.randomUUID(), engagements: [] });
}

/** Gives the id that ties a "Did it work out?" answer to this visit. */
export const currentVisitId = () => read()?.visit_id;

/** Counts a search and keeps its answers as the persona. Going back to the same results is not new. */
export function recordSearch(persona: Persona, location: string | undefined): void {
  const visit = read();
  if (!visit) return;
  const place = location?.trim() ?? '';
  const zipcode = MASSACHUSETTS_ZIP.test(place) ? place : undefined;
  const answers = JSON.stringify([persona, zipcode]);
  if (visit.persona && JSON.stringify([visit.persona, visit.zipcode]) === answers) return;
  save(addEngagement({ ...visit, persona, zipcode }, 'search'));
}

/** Counts something the visitor did with one place. */
export function recordEngagement(kind: Exclude<Engagement['kind'], 'search'>, placeId: string): void {
  const visit = read();
  if (visit) save(addEngagement(visit, kind, placeId));
}
