import { useSyncExternalStore } from 'react';

/**
 * The journey: the visitor's answers in the decision steps, stored in
 * `sessionStorage` under the key `boston-repair-journey`.
 *
 * Every write passes through `sanitizeState`, so the stored journey holds only
 * allowed values. A stored value that fails the check reads as missing.
 * `journeySearchParams.ts` converts the journey to and from URL parameters and
 * holds the rule that decides which of the two wins.
 *
 * Storage belongs to one browser tab. A change fires the window event
 * `boston-repair-journey-change`, which `useJourneyState` listens for.
 */

export type DecisionGoal = 'repair' | 'reuse' | 'circular' | 'recycle';
export type DecisionPriority = 'money' | 'time';
export type TravelMode = 'walk' | 'transit' | 'bike' | 'drive';
/**
 * The condition of the item and what the visitor wants to do with it.
 * The URL can set both. No page asks for them today.
 * `serviceTypeSuggestion` maps a pair of answers to a goal.
 */
export type ItemCondition = 'working' | 'broken';
export type ItemIntent = 'keep' | 'pass-on';
/**
 * How the visitor wants a repair done: at a free repair event or at a paid
 * shop. `/decide/repair` asks for it. The answer is stored and carried in the
 * URL, and it does not change the routing or the results.
 */
export type RepairMode = 'event' | 'shop';

export interface GoalPresentation {
  resultTitle: string;
  optionNoun: string;
  noMatchTitle: string;
}

export interface GoalRecommendation {
  title: string;
  intro: string;
  nextStep: string;
}

export interface RepairItem {
  id: string;
  type: string;
  brand: string;
  model: string;
}

export interface JourneyState {
  goal?: DecisionGoal;
  /** The condition of the item. Only the URL sets it today. */
  condition?: ItemCondition;
  /** What the visitor wants to do with the item. Only the URL sets it today. */
  intent?: ItemIntent;
  /** How the visitor wants the repair done, asked on `/decide/repair`. */
  repairMode?: RepairMode;
  items: RepairItem[];
  priority?: DecisionPriority;
  travelMode?: TravelMode;
  locationInput: string;
  willingDistance?: number;
}

const STORAGE_KEY = 'boston-repair-journey';
const JOURNEY_EVENT = 'boston-repair-journey-change';

const EMPTY_STATE: JourneyState = {
  items: [],
  locationInput: '',
};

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

/**
 * Reads the stored journey.
 *
 * @returns The journey from `sessionStorage`. An optional field that fails its
 *   check is missing from the result. `items` becomes `[]` and `locationInput`
 *   becomes `''`. The empty journey has those two values and no others. It
 *   comes back in five cases:
 *   - Nothing is stored.
 *   - The stored text is not valid JSON.
 *   - The stored JSON is not an object, such as `null`, a number, or text.
 *   - The store cannot be read.
 *   - There is no `window`.
 * @remarks The checks: `items` keeps only entries that have the string fields
 *   `id`, `type`, `brand`, and `model`. An entry keeps any extra properties it
 *   has, because the check reads only those four fields. `locationInput` is
 *   cut to 100 characters. `willingDistance` is 1, 3, 5, 10, or 20.
 *
 *   The cut counts UTF-16 code units, as `slice(0, 100)` does. An emoji takes
 *   two units. When the cut falls between them, the text ends with half of the
 *   pair, a lone high surrogate, and is not well formed. 98 letters and an
 *   emoji are 100 units and stay whole. 99 letters and an emoji end in the
 *   lone half. `updateJourneyState` applies the same checks.
 *
 *   It does not write. A damaged stored value stays in storage until the next
 *   write. The empty journey is one shared object, so do not mutate the result.
 *
 * @example
 * // storage holds {"goal":"reuse","items":[],"locationInput":"02131","bogus":1}
 * getJourneyState();
 * // { goal: 'reuse', items: [], locationInput: '02131' }
 * // Fields with no value are undefined and are left out here.
 */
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
 * Merges a patch into the stored journey and saves the result.
 *
 * @param patch - The fields to set. A key that is present replaces the stored
 *   field. When its value is `undefined` or not allowed, the field is cleared:
 *   an optional field is missing, `items` becomes `[]`, and `locationInput`
 *   becomes `''`. A key that is absent leaves the field alone. `items`
 *   replaces the whole list.
 * @returns The journey that was saved, with every field checked as in
 *   {@link getJourneyState}.
 * @throws What `sessionStorage.setItem` throws, such as a quota error. Throws
 *   `ReferenceError` when there is no `window`.
 * @remarks It does not mutate `patch`. It saves and fires
 *   `boston-repair-journey-change` on every call, including `{}`.
 *
 *   Failure residue: when `setItem` throws, the stored journey stays as it was
 *   and no event fires.
 *
 *   Overlap: a call reads, merges, and writes in one synchronous step, so two
 *   calls in one tab do not interleave. Each tab has its own storage.
 *
 * @example
 * updateJourneyState({ goal: 'repair', willingDistance: 5, locationInput: '02131' });
 * // { goal: 'repair', items: [], locationInput: '02131', willingDistance: 5 }
 * updateJourneyState({ goal: 'nope' as never });
 * // { items: [], locationInput: '02131', willingDistance: 5 }
 */
export function updateJourneyState(patch: Partial<JourneyState>): JourneyState {
  const next = sanitizeState({ ...getJourneyState(), ...patch });
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(JOURNEY_EVENT));
  return next;
}

/**
 * Clears the stored journey.
 *
 * @throws What `sessionStorage.removeItem` throws. Throws `ReferenceError` when
 *   there is no `window`.
 * @remarks It removes the storage key and then fires
 *   `boston-repair-journey-change`. It fires the event even when nothing was
 *   stored. After a call, {@link getJourneyState} returns the empty journey.
 *   When `removeItem` throws, the stored journey stays and no event fires.
 *
 * @example
 * resetJourneyState();
 * getJourneyState(); // { items: [], locationInput: '' }
 */
export function resetJourneyState(): void {
  window.sessionStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event(JOURNEY_EVENT));
}

function subscribe(listener: () => void): () => void {
  window.addEventListener(JOURNEY_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(JOURNEY_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}

// useSyncExternalStore compares snapshots by reference. A new parsed object on
// every call would never compare equal and would re-render without end, so the
// last object is kept until the stored content changes.
let cachedSerialized = '';
let cachedState = EMPTY_STATE;

function getSnapshot(): JourneyState {
  const state = getJourneyState();
  const serialized = JSON.stringify(state);
  if (serialized !== cachedSerialized) {
    cachedSerialized = serialized;
    cachedState = state;
  }
  return cachedState;
}

/**
 * React hook that returns the stored journey and re-renders the component when
 * the journey changes.
 *
 * @returns The journey, as {@link getJourneyState} returns it. During a server
 *   render it returns the empty journey, whatever the storage holds.
 * @remarks The event `boston-repair-journey-change` and the window `storage`
 *   event each make it read storage again. It returns the same object while
 *   the checked journey is unchanged. So an event, or a stored value that
 *   differs only in a key the checks drop, does not by itself cause a render.
 *   A render follows only when the checked journey differs from the last one
 *   returned. Call it only inside a component. It does not write.
 *
 * @example
 * // storage holds a goal of 'reuse'
 * const Goal = () => createElement('p', null, useJourneyState().goal ?? 'none');
 * renderToString(createElement(Goal)); // '<p>none</p>'
 */
export function useJourneyState(): JourneyState {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY_STATE);
}

/**
 * Makes a new item for the journey.
 *
 * @param type - The item type. It is not checked. Defaults to `''`.
 * @returns A new object with the given `type` and empty `brand` and `model`.
 *   The `id` is `crypto.randomUUID()` when the global `crypto` has it.
 *   Otherwise the `id` is `item-` and the time in milliseconds, so two calls in
 *   the same millisecond give the same `id`.
 * @throws What `crypto.randomUUID()` throws. The error is not caught, so no
 *   item is made.
 * @remarks It does not write to storage. It does not check for `window`. It
 *   reads the global `crypto`, so it runs wherever that global exists, such as
 *   a server render on Node 24. Where `crypto` is missing, it takes the
 *   `item-` `id`.
 *
 * @example
 * createRepairItem('Tool');
 * // { id: '<random UUID>', type: 'Tool', brand: '', model: '' }
 */
export function createRepairItem(type = ''): RepairItem {
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `item-${Date.now()}`;
  return { id, type, brand: '', model: '' };
}

/**
 * Finds the first decision step that still lacks an answer.
 *
 * @param state - The journey to check. Not mutated.
 * @returns The first of these that applies. `/decision/goal` when `goal` is
 *   missing. `/decision/items` when `items` is empty or any item `type` is
 *   empty after trimming. `/decision/preferences` when `priority` is missing.
 *   `/decision/travel` when `travelMode` or `willingDistance` is missing or
 *   `locationInput` is empty after trimming. `null` when none applies.
 * @remarks It checks that an answer exists and does not check its format. The
 *   recommendation step has no answer, so it has no entry. For
 *   `willingDistance`, missing means any false value: `undefined`, `0`, or
 *   `NaN`. Any other number counts as answered, including `-1` and `2`.
 *
 * @example
 * firstIncompleteRoute({ items: [], locationInput: '' }); // '/decision/goal'
 * firstIncompleteRoute({
 *   goal: 'repair',
 *   items: [{ id: 'a', type: 'Tool', brand: '', model: '' }],
 *   priority: 'money',
 *   locationInput: '',
 * }); // '/decision/travel'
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
 * Checks the location text from the travel step.
 *
 * @param value - The text. White space at the start and end is ignored.
 * @returns `true` for a ZIP code or a place name. A ZIP code is five digits
 *   that start with `021` or `022`, from `02100` to `02299`. A place name has 2
 *   to 50 characters. It starts with a letter from `a` to `z`, in either case,
 *   and continues with such letters, spaces, periods, apostrophes, or hyphens.
 *   Everything else gives `false`, including the empty string, a digit in a
 *   name, and a letter with an accent.
 * @remarks It does not check that the ZIP code or the place exists.
 *
 * @example
 * isValidLocationInput(' 02131 '); // true
 * isValidLocationInput("St. Mary's"); // true
 * isValidLocationInput('02300'); // false
 * isValidLocationInput('Zürich'); // false
 */
export function isValidLocationInput(value: string): boolean {
  const normalized = value.trim();
  return /^02[12]\d{2}$/.test(normalized) || /^[a-zA-Z][a-zA-Z .'-]{1,49}$/.test(normalized);
}

/**
 * Maps an item type to a search category.
 *
 * @param type - The item type text, in any case.
 * @returns `electronics` when the text contains `television`, `tv`,
 *   `computer`, `phone`, or `electronic`. Otherwise `clothing` for `coat`,
 *   `shirt`, `pants`, `dress`, `clothing`, or `textile`. Otherwise `tools` for
 *   `tool`, `drill`, or `saw`. Otherwise `shoes` for `shoe` or `boot`.
 *   Otherwise, and for the empty string, `null`. The first rule that matches
 *   wins, and a rule matches inside a word, so `Stool` gives `tools`.
 * @remarks The result is one of four of the six values in `ITEM_CATEGORIES` in
 *   `searchParams.ts`. No type gives `books` or `furniture`.
 *
 * @example
 * itemCategory('Computer or phone'); // 'electronics'
 * itemCategory('Dress shoes'); // 'clothing'
 * itemCategory('Other item'); // null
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
 * Suggests a goal from the condition of an item and the visitor's intent.
 *
 * @param state - Only `condition` and `intent` are read.
 * @returns `undefined` when either is missing. Otherwise: `working` with
 *   `keep` gives `maintain-tips`. `working` with `pass-on` gives `reuse`.
 *   `broken` with `keep` gives `repair`. `broken` with `pass-on` gives
 *   `recycle`.
 * @remarks It is pure. Only tests call it today, so it does not change any
 *   route or any result.
 *
 * @example
 * serviceTypeSuggestion({ condition: 'broken', intent: 'keep' }); // 'repair'
 * serviceTypeSuggestion({ condition: 'broken' }); // undefined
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

/**
 * Gives the headings that the results page shows for a goal.
 *
 * @param goal - The goal. Optional.
 * @returns A new object with `resultTitle`, `optionNoun`, and `noMatchTitle`.
 *   `optionNoun` is `reuse` for `reuse`, `circular` for `circular`, and
 *   `recycling` for `recycle`. `repair`, `undefined`, and any other value give
 *   `repair`. For every goal, `resultTitle` is `Your {optionNoun} options`. Also,
 *   `noMatchTitle` is `No {optionNoun} match is available in the preview data`.
 *
 * @example
 * goalPresentation('recycle');
 * // { resultTitle: 'Your recycling options', optionNoun: 'recycling',
 * //   noMatchTitle: 'No recycling match is available in the preview data' }
 */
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
 * Gives the recommendation text that the recommendation step shows for a goal.
 *
 * @param goal - The goal. Optional.
 * @returns A new object with `title`, `intro`, and `nextStep`. `repair`,
 *   `undefined`, and any other value give the repair text. The text for each
 *   goal is exactly:
 *   - `reuse`. `title`: 'Help a working item find its next use'. `intro`:
 *     'Reuse or donation can keep a useful product in circulation without
 *     requiring a new owner to buy one.' `nextStep`: 'Compare reuse and
 *     donation providers, then contact one to confirm that they accept your
 *     item’s type and condition before making a trip.'
 *   - `circular`. `title`: 'Keep the item useful through a circular option'.
 *     `intro`: 'Reuse, resale, sharing, or rental may preserve the item’s
 *     useful value.' `nextStep`: 'Compare the available circular options, then
 *     contact the provider to confirm your exact item and current
 *     availability.'
 *   - `recycle`. `title`: 'Find a responsible end-of-life option'. `intro`:
 *     'Recycling is appropriate when repair and reuse are not practical and an
 *     approved material pathway exists.' `nextStep`: 'We will look for
 *     recycling listings for your item. If the preview data has no match, you
 *     will get clear recovery choices instead of an invented recommendation.'
 *   - `repair`. `title`: 'Start by checking whether repair is practical'.
 *     `intro`: 'Repair can keep the product in use and avoid an unnecessary
 *     replacement.' `nextStep`: 'Compare repair providers, then contact one to
 *     confirm they work on your exact item, brand, and model. Do not travel
 *     until price, timing, and acceptance are clear.'
 *
 * @example
 * goalRecommendation('reuse').title; // 'Help a working item find its next use'
 * goalRecommendation().title; // 'Start by checking whether repair is practical'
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
