/**
 * @fileoverview journeyState.ts
 *
 * Think of this file as a notepad that follows the visitor through the questions: what is it,
 * is it broken, how far can you go? Every step writes on the same pad, and the results page
 * reads it.
 *
 * The pad belongs to one browser tab and is thrown away when the tab closes. Nothing here says
 * who the visitor is.
 */

import { useSyncExternalStore } from 'react';

/**
 * Stores the journey, the visitor's answers in the decision steps, in
 * `sessionStorage` under the key `boston-repair-journey`.
 */

/** What the visitor wants to do with the item. */
export type DecisionGoal = 'repair' | 'reuse' | 'circular' | 'recycle';
/** What matters most to the visitor: saving money or saving time. */
export type DecisionPriority = 'money' | 'time';
/** How the visitor gets around. */
export type TravelMode = 'walk' | 'transit' | 'bike' | 'drive';
/** Whether the item still works. */
export type ItemCondition = 'working' | 'broken';
/** Whether the visitor wants to keep it or pass it on. */
export type ItemIntent = 'keep' | 'pass-on';
/** Where to have it repaired: at a free community event (`event`) or in a paid shop (`shop`). */
export type RepairMode = 'event' | 'shop';

/**
 * The headings of the results page, worded for one goal.
 *
 * - `resultTitle`: the title of the page.
 * - `optionNoun`: the word that goes in front of "options".
 * - `noMatchTitle`: what the page says when nothing fits.
 */
export interface GoalPresentation {
  resultTitle: string;
  optionNoun: string;
  noMatchTitle: string;
}

/** The advice in the middle of the questions: a title, the reason, and what to do next. */
export interface GoalRecommendation {
  title: string;
  intro: string;
  nextStep: string;
}

/**
 * One item the visitor brings. Brand and model are typed in freely, so they never leave the tab
 * for our counts.
 */
export interface RepairItem {
  id: string;
  type: string;
  brand: string;
  model: string;
}

/** The whole notepad. Everything except the items and the place can still be blank. */
export interface JourneyState {
  goal?: DecisionGoal;
  /** Whether the item works. It comes from the web address, for example from a shared link. */
  condition?: ItemCondition;
  /** Whether to keep it or pass it on. It comes from the web address too. */
  intent?: ItemIntent;
  repairMode?: RepairMode;
  items: RepairItem[];
  priority?: DecisionPriority;
  travelMode?: TravelMode;
  locationInput: string;
  willingDistance?: number;
}

/** Where the browser keeps the notepad. */
const STORAGE_KEY = 'boston-repair-journey';
/**
 * The signal we send out when something was written on it, so every open part of the page can
 * catch up.
 */
const JOURNEY_EVENT = 'boston-repair-journey-change';

/** A blank notepad. */
const EMPTY_STATE: JourneyState = {
  items: [],
  locationInput: '',
};

/** Checks that something read from the browser really is an item. */
function isRepairItem(value: unknown): value is RepairItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<RepairItem>;
  return (
    typeof item.id === 'string' &&
    typeof item.type === 'string' &&
    typeof item.brand === 'string' &&
    typeof item.model === 'string'
  );
}

/**
 * Cleans up what was read from the browser, and keeps only answers we know.
 *
 * Stored text can be old, damaged, or edited by hand. A strange answer turns into "not answered
 * yet", so the visitor simply gets asked again.
 */
function sanitizeState(value: unknown): JourneyState {
  if (!value || typeof value !== 'object') return EMPTY_STATE;
  const candidate = value as Partial<JourneyState>;
  const validGoals: DecisionGoal[] = ['repair', 'reuse', 'circular', 'recycle'];
  const validPriorities: DecisionPriority[] = ['money', 'time'];
  const validTravelModes: TravelMode[] = ['walk', 'transit', 'bike', 'drive'];
  const validConditions: ItemCondition[] = ['working', 'broken'];
  const validIntents: ItemIntent[] = ['keep', 'pass-on'];
  const validRepairModes: RepairMode[] = ['event', 'shop'];

  return {
    goal: validGoals.includes(candidate.goal as DecisionGoal) ? candidate.goal : undefined,
    condition: validConditions.includes(candidate.condition as ItemCondition)
      ? candidate.condition
      : undefined,
    intent: validIntents.includes(candidate.intent as ItemIntent) ? candidate.intent : undefined,
    repairMode: validRepairModes.includes(candidate.repairMode as RepairMode)
      ? candidate.repairMode
      : undefined,
    items: Array.isArray(candidate.items) ? candidate.items.filter(isRepairItem) : [],
    priority: validPriorities.includes(candidate.priority as DecisionPriority)
      ? candidate.priority
      : undefined,
    travelMode: validTravelModes.includes(candidate.travelMode as TravelMode)
      ? candidate.travelMode
      : undefined,
    locationInput:
      typeof candidate.locationInput === 'string' ? candidate.locationInput.slice(0, 100) : '',
    willingDistance:
      typeof candidate.willingDistance === 'number' &&
      [1, 3, 5, 10, 20].includes(candidate.willingDistance)
        ? candidate.willingDistance
        : undefined,
  };
}

/** Reads the notepad. A missing or damaged one counts as blank. */
export function getJourneyState(): JourneyState {
  if (typeof window === 'undefined') return EMPTY_STATE;

  try {
    const saved = window.sessionStorage.getItem(STORAGE_KEY);
    return saved ? sanitizeState(JSON.parse(saved)) : EMPTY_STATE;
  } catch {
    return EMPTY_STATE;
  }
}

/**
 * Writes some answers on the notepad and tells everyone who is watching. Answers that are not
 * mentioned stay as they are.
 */
export function updateJourneyState(patch: Partial<JourneyState>): JourneyState {
  const next = sanitizeState({ ...getJourneyState(), ...patch });
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(JOURNEY_EVENT));
  return next;
}

/** Throws the notepad away, for a visitor who wants to start over. */
export function resetJourneyState(): void {
  window.sessionStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event(JOURNEY_EVENT));
}

/**
 * Calls back after every change, and hands out a way to stop. It also hears about changes made
 * by other frames of the same tab.
 */
export function subscribeToJourney(listener: () => void): () => void {
  window.addEventListener(JOURNEY_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(JOURNEY_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}

/** The last notepad we handed out, as text, for comparing. */
let cachedSerialized = '';
/**
 * The last notepad we handed out.
 *
 * React checks whether it was given the very same object. We keep handing out this one until
 * something really changes, since a fresh copy each time would make the page redraw forever.
 */
let cachedState = EMPTY_STATE;

/** Hands React the current notepad, and the same object as before when nothing changed. */
function getSnapshot(): JourneyState {
  const state = getJourneyState();
  const serialized = JSON.stringify(state);
  if (serialized !== cachedSerialized) {
    cachedSerialized = serialized;
    cachedState = state;
  }
  return cachedState;
}

/** Gives a screen the notepad, and redraws the screen whenever someone writes on it. */
export function useJourneyState(): JourneyState {
  return useSyncExternalStore(subscribeToJourney, getSnapshot, () => EMPTY_STATE);
}

/**
 * Starts a blank line for one more item, with a number of its own so the screen can tell two
 * alike items apart.
 */
export function createRepairItem(type = ''): RepairItem {
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `item-${Date.now()}`;
  return { id, type, brand: '', model: '' };
}

/**
 * Finds the first question that still needs an answer, and gives the page to go to. Nothing
 * means that all of them are done.
 */
export function firstIncompleteRoute(state: JourneyState): string | null {
  if (!state.goal) return '/decision/goal';
  if (state.items.length === 0 || state.items.some((item) => item.type.trim().length === 0)) {
    return '/decision/items';
  }
  if (!state.priority) return '/decision/preferences';
  if (!state.travelMode || !state.locationInput.trim() || !state.willingDistance) {
    return '/decision/travel';
  }
  return null;
}

/**
 * Checks that the place makes sense: a Boston-area ZIP code, or a name made of letters, such as
 * "Roxbury".
 */
export function isValidLocationInput(value: string): boolean {
  const normalized = value.trim();
  return /^02[12]\d{2}$/.test(normalized) || /^[a-zA-Z][a-zA-Z .'-]{1,49}$/.test(normalized);
}

/**
 * Finds the group an item belongs to, from the words the visitor used. A "coat" is clothing.
 * When no word fits, the search looks through every group.
 */
export function itemCategory(type: string): string | null {
  const normalized = type.toLowerCase();
  if (/television|tv|computer|phone|electronic/.test(normalized)) return 'electronics';
  if (/coat|shirt|pants|dress|clothing|textile/.test(normalized)) return 'clothing';
  if (/tool|drill|saw/.test(normalized)) return 'tools';
  if (/shoe|boot/.test(normalized)) return 'shoes';
  return null;
}

/**
 * Suggests a way forward from two simple answers.
 *
 * - It works and you want to keep it: tips for looking after it.
 * - It works and you want to pass it on: reuse.
 * - It is broken and you want to keep it: repair.
 * - It is broken and you do not: recycle.
 */
export function serviceTypeSuggestion(
  state: Pick<JourneyState, 'condition' | 'intent'>,
): 'maintain-tips' | DecisionGoal | undefined {
  if (!state.condition || !state.intent) return undefined;
  if (state.condition === 'working' && state.intent === 'keep') return 'maintain-tips';
  if (state.condition === 'working' && state.intent === 'pass-on') return 'reuse';
  if (state.condition === 'broken' && state.intent === 'keep') return 'repair';
  return 'recycle';
}

/** Picks the headings of the results page for a goal. Without a goal, it talks about repair. */
export function goalPresentation(goal?: DecisionGoal): GoalPresentation {
  switch (goal) {
    case 'reuse':
      return {
        resultTitle: 'Your reuse options',
        optionNoun: 'reuse',
        noMatchTitle: 'No reuse match is available in the preview data',
      };
    case 'circular':
      return {
        resultTitle: 'Your circular options',
        optionNoun: 'circular',
        noMatchTitle: 'No circular match is available in the preview data',
      };
    case 'recycle':
      return {
        resultTitle: 'Your recycling options',
        optionNoun: 'recycling',
        noMatchTitle: 'No recycling match is available in the preview data',
      };
    default:
      return {
        resultTitle: 'Your repair options',
        optionNoun: 'repair',
        noMatchTitle: 'No repair match is available in the preview data',
      };
  }
}

/**
 * Picks the advice for a goal. Without a goal, it talks about repair.
 *
 * Each piece of advice ends with "contact them first", because our data cannot promise that a
 * place takes one particular item.
 */
export function goalRecommendation(goal?: DecisionGoal): GoalRecommendation {
  switch (goal) {
    case 'reuse':
      return {
        title: 'Help a working item find its next use',
        intro:
          'Reuse or donation can keep a useful product in circulation without requiring a new owner to buy one.',
        nextStep:
          'Compare reuse and donation providers, then contact one to confirm that they accept your item’s type and condition before making a trip.',
      };
    case 'circular':
      return {
        title: 'Keep the item useful through a circular option',
        intro: 'Reuse, resale, sharing, or rental may preserve the item’s useful value.',
        nextStep:
          'Compare the available circular options, then contact the provider to confirm your exact item and current availability.',
      };
    case 'recycle':
      return {
        title: 'Find a responsible end-of-life option',
        intro:
          'Recycling is appropriate when repair and reuse are not practical and an approved material pathway exists.',
        nextStep:
          'We will look for recycling listings for your item. If the preview data has no match, you will get clear recovery choices instead of an invented recommendation.',
      };
    default:
      return {
        title: 'Start by checking whether repair is practical',
        intro: 'Repair can keep the product in use and avoid an unnecessary replacement.',
        nextStep:
          'Compare repair providers, then contact one to confirm they work on your exact item, brand, and model. Do not travel until price, timing, and acceptance are clear.',
      };
  }
}
