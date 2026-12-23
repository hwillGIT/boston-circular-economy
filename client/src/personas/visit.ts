/**
 * @fileoverview visit.ts
 *
 * Think of this file as the clicker someone holds at a museum door. It counts that a visit
 * happened and what the visitor looked for, and has no idea who walked in.
 *
 * Each visit gets a random number that lives in one browser tab. Close the tab and the number
 * is gone, so the same person coming back tomorrow is a new visit to us.
 */

import { getJourneyState, subscribeToJourney } from '../decision/journeyState';
import {
  savePersonaVisit,
  type Choice,
  type Engagement,
  type Persona,
  type PersonaVisitInput,
} from '../lib/api';
import { personaFromJourney } from './persona';

/** Where the browser keeps this visit. */
const STORAGE_KEY = 'boston-persona-visit';
/** What a Massachusetts ZIP code looks like. Our counts are about neighborhoods here. */
const MASSACHUSETTS_ZIP = /^0(1\d|2[0-7])\d{2}$/;

/**
 * A second copy of the visit, for browsers that refuse to store anything. It lasts until the
 * page reloads.
 */
let current: PersonaVisitInput | undefined;

/** Finds this visit, if there is one. */
function read(): PersonaVisitInput | undefined {
  try {
    const stored = window.sessionStorage.getItem(STORAGE_KEY);
    return stored ? (JSON.parse(stored) as PersonaVisitInput) : current;
  } catch {
    return current;
  }
}

/**
 * Keeps the visit in the browser and sends it to the server.
 *
 * Counting must never get in anyone's way. When it fails, the visitor hears nothing about it.
 */
function save(visit: PersonaVisitInput): void {
  current = visit;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(visit));
  } catch {
    // The browser refused. `current` still has the visit.
  }
  void savePersonaVisit(visit).catch(() => undefined);
}

/**
 * Adds something the visitor did. Doing the same thing again raises its count instead of adding
 * a new line.
 */
function addEngagement(
  visit: PersonaVisitInput,
  kind: Engagement['kind'],
  placeId?: string,
): PersonaVisitInput {
  /** Whether two lines are about the same action at the same place. */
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

/**
 * Starts a visit when the first page opens. More pages in the same tab still count as one
 * visit.
 */
export function startVisit(): void {
  if (!read() && 'randomUUID' in crypto) {
    save({ visit_id: crypto.randomUUID(), choices: [], engagements: [] });
  }
}

/**
 * Writes down every answer that is different from the last one to the same question.
 *
 * This keeps a trail of changed minds, such as "repair" first and "reuse" later. Reloading the
 * page adds nothing to it.
 */
function recordChoices(): void {
  const visit = read();
  if (!visit) return;
  const answers = Object.entries(personaFromJourney(getJourneyState())) as Array<
    [Choice['question'], unknown]
  >;
  const given = answers
    .map(([question, answer]) => ({ question, answer: String(answer ?? '') }))
    .filter(
      ({ question, answer }) =>
        answer !== '' &&
        answer !== visit.choices.filter((choice) => choice.question === question).at(-1)?.answer,
    );
  if (given.length > 0) save({ ...visit, choices: [...visit.choices, ...given] });
}

/** Listens to the notepad for as long as the site is open. */
export const followChoices = () => subscribeToJourney(recordChoices);

/**
 * The number of this visit. It connects a later "It was repaired" with the search that led
 * there.
 */
export const currentVisitId = () => read()?.visit_id;

/**
 * Counts a search and keeps the persona that goes with it. Going back to the same results does
 * not count twice.
 */
export function recordSearch(persona: Persona, location: string | undefined): void {
  const visit = read();
  if (!visit) return;
  const place = location?.trim() ?? '';
  const zipcode = MASSACHUSETTS_ZIP.test(place) ? place : undefined;
  const answers = JSON.stringify([persona, zipcode]);
  if (visit.persona && JSON.stringify([visit.persona, visit.zipcode]) === answers) return;
  save(addEngagement({ ...visit, persona, zipcode }, 'search'));
}

/** Counts something the visitor did with one place, such as calling it. */
export function recordEngagement(kind: Exclude<Engagement['kind'], 'search'>, placeId: string): void {
  const visit = read();
  if (visit) save(addEngagement(visit, kind, placeId));
}
