/**
 * @fileoverview personas.test.ts
 *
 * Checks how visits are counted. The promise on our FAQ page is tested here: a visit never
 * holds anything that could say who someone is.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JourneyState } from '../decision/journeyState';
import { describePersona, personaFromJourney, personaFromSearch } from './persona';

/**
 * A visitor with a coat, a shirt, and a teapot. One brand holds a person's name, to prove that
 * it never leaves the browser.
 */
const journey: JourneyState = {
  goal: 'repair',
  items: [
    { id: 'a', type: 'Coat or jacket', brand: 'Nora Quill', model: 'secret' },
    { id: 'b', type: 'Shirt', brand: '', model: '' },
    { id: 'c', type: 'My red teapot', brand: '', model: '' },
  ],
  priority: 'money',
  travelMode: 'transit',
  willingDistance: 3,
  locationInput: '02124',
};

/** A pretend browser store. */
let stored: Map<string, string>;
/** The code we test. It is loaded fresh for every test, like opening the page again. */
let visit: typeof import('./visit');
/** Everything that was sent to the server so far. */
const sent = () =>
  vi.mocked(fetch).mock.calls.map(([, request]) => JSON.parse(request!.body as string));

beforeEach(async () => {
  stored = new Map();
  vi.stubGlobal('localStorage', { getItem: () => null });
  const target = new EventTarget();
  vi.stubGlobal('window', {
    addEventListener: target.addEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
    sessionStorage: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    },
  });
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(null, { status: 204 })));
  vi.resetModules();
  visit = await import('./visit');
});
afterEach(() => vi.unstubAllGlobals());

/** What the answers add up to. */
describe('a persona', () => {
  it('holds the answers, and nothing the visitor typed', () => {
    const persona = personaFromJourney(journey);
    expect(persona).toMatchObject({ goal: 'repair', item_categories: ['clothing'], willing_miles: 3 });
    expect(JSON.stringify(persona)).not.toMatch(/Nora|secret|teapot/);
  });

  it('takes the choices of a search address', () => {
    const search = { zipcode: '02130', radius: 2.5, category: 'shoes', serviceType: 'donate' } as const;
    expect(personaFromSearch(search, { items: [], locationInput: '' })).toMatchObject({
      goal: 'reuse',
      item_categories: ['shoes'],
      willing_miles: 3,
    });
  });

  it('reads as one sentence', () => {
    expect(describePersona(personaFromJourney(journey))).toBe(
      'Repair it, clothing, saving money, public transit, within 3 miles',
    );
  });
});

/** How changed minds are kept, in order. */
describe('the trail of choices', () => {
  it('keeps every answer in order, including a change of mind', async () => {
    const { updateJourneyState } = await import('../decision/journeyState');
    visit.startVisit();
    visit.followChoices();
    updateJourneyState({ goal: 'repair' });
    updateJourneyState({ goal: 'repair', priority: 'money' });
    updateJourneyState({ goal: 'reuse', locationInput: '02124' });
    expect(sent().at(-1).choices).toEqual([
      { question: 'goal', answer: 'repair' },
      { question: 'priority', answer: 'money' },
      { question: 'goal', answer: 'reuse' },
    ]);
  });

  it('never holds what the visitor typed', async () => {
    const { updateJourneyState } = await import('../decision/journeyState');
    visit.startVisit();
    visit.followChoices();
    updateJourneyState({ ...journey, items: [...journey.items].reverse() });
    expect(sent().at(-1).choices).toContainEqual({ question: 'item_categories', answer: 'clothing' });
    expect(JSON.stringify(sent())).not.toMatch(/Nora|secret|teapot/);
  });

  it('starts over without counting the same answer as a change', async () => {
    const { resetJourneyState, updateJourneyState } = await import('../decision/journeyState');
    visit.startVisit();
    visit.followChoices();
    updateJourneyState({ goal: 'repair' });
    resetJourneyState();
    updateJourneyState({ goal: 'repair' });
    expect(sent().at(-1).choices).toHaveLength(1);
  });
});

/** What counts as one visit, and what counts as something new within it. */
describe('a visit', () => {
  it('survives a page reload in the same tab', async () => {
    visit.startVisit();
    const id = visit.currentVisitId();
    vi.resetModules();
    visit = await import('./visit');
    visit.startVisit();
    expect(visit.currentVisitId()).toBe(id);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('counts once, whatever the visitor opens', () => {
    visit.startVisit();
    visit.startVisit();
    expect(sent()).toEqual([{ visit_id: visit.currentVisitId(), choices: [], engagements: [] }]);
  });

  it('counts a repeated search once, and a changed one again', () => {
    visit.startVisit();
    visit.recordSearch(personaFromJourney(journey), '02124');
    visit.recordSearch(personaFromJourney(journey), '02124');
    expect(sent().at(-1).engagements).toEqual([{ kind: 'search', times: 1 }]);
    visit.recordSearch(personaFromJourney({ ...journey, priority: 'time' }), '02124');
    expect(sent().at(-1)).toMatchObject({
      persona: { priority: 'time' },
      zipcode: '02124',
      engagements: [{ kind: 'search', times: 2 }],
    });
  });

  it('leaves out a place name, which is not a ZIP code', () => {
    visit.startVisit();
    visit.recordSearch(personaFromJourney(journey), 'Dorchester');
    expect(sent().at(-1).zipcode).toBeUndefined();
  });

  it('counts each place on its own', () => {
    visit.startVisit();
    visit.recordEngagement('call', 'tailor');
    visit.recordEngagement('call', 'cobbler');
    visit.recordEngagement('call', 'tailor');
    expect(sent().at(-1).engagements).toEqual([
      { kind: 'call', place_id: 'cobbler', times: 1 },
      { kind: 'call', place_id: 'tailor', times: 2 },
    ]);
  });

  it('stays silent when the server cannot be reached', async () => {
    vi.mocked(fetch).mockRejectedValue(new Error('offline'));
    visit.startVisit();
    await new Promise((done) => setTimeout(done));
    expect(fetch).toHaveBeenCalledOnce();
  });
});
