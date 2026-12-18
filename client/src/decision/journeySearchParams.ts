/**
 * Converts the journey to and from URL search parameters, and sets which of
 * the two wins.
 *
 * `journeyState.ts` stores the journey in `sessionStorage`. The URL is the
 * form that a visitor can share. Only `journeySearchParams.ts` converts
 * between the two, and only it sets precedence.
 *
 * - A valid URL value replaces the stored value of that field. Each field is
 *   decided on its own. `items` is one field: a valid list replaces the whole
 *   stored list.
 * - A missing or invalid URL value is ignored, and the stored value stays.
 *   One exception, for `items`, is stated in `journeyFromSearchParams`.
 * - The URL has one key per field: `goal`, `condition`, `intent`,
 *   `repairMode`, `items`, `priority`, `travelMode`, `location`, and
 *   `distance`. `items` is a comma-separated list of slugs, as in
 *   `items=clothing,tools`.
 * - The URL carries the item types only. The `id`, `brand`, and `model` of an
 *   item are not in the URL.
 * - Nine routes call `hydrateJourneyFromSearch` in `beforeLoad`: `/decide`,
 *   `/decide/reuse`, `/decide/recycle`, `/decide/repair`, and the five
 *   `/decision/*` steps. `/decide/join` and `/decide/service-type` do not.
 */

import {
  createRepairItem,
  getJourneyState,
  updateJourneyState,
  type DecisionGoal,
  type DecisionPriority,
  type ItemCondition,
  type ItemIntent,
  type JourneyState,
  type RepairItem,
  type RepairMode,
  type TravelMode,
} from './journeyState';

export const DECISION_GOALS: DecisionGoal[] = ['repair', 'reuse', 'circular', 'recycle'];
export const DECISION_PRIORITIES: DecisionPriority[] = ['money', 'time'];
export const DECISION_TRAVEL_MODES: TravelMode[] = ['walk', 'transit', 'bike', 'drive'];
export const REPAIR_MODES: RepairMode[] = ['event', 'shop'];
export const ITEM_CONDITIONS: ItemCondition[] = ['working', 'broken'];
export const ITEM_INTENTS: ItemIntent[] = ['keep', 'pass-on'];
/**
 * The allowed values of `willingDistance`, in miles. `sanitizeState` in
 * `journeyState.ts` holds the same five numbers in its own list. A change
 * needs both.
 */
export const WILLING_DISTANCES = [1, 3, 5, 10, 20];

/**
 * Maps each of the six lower-case item-type slugs to its item type.
 * `electronics` is `Computer or phone`. `television` is `Television`, so a
 * link can name it. Each type has one slug, so the map reverses without loss.
 *
 * @remarks A lookup with a plain key also finds inherited properties.
 * `'constructor' in ITEM_TYPE_SLUGS` is `true`. See `journeyFromSearchParams`.
 */
export const ITEM_TYPE_SLUGS: Record<string, string> = {
  clothing: 'Clothing or textiles',
  tools: 'Tool',
  electronics: 'Computer or phone',
  television: 'Television',
  shoes: 'Shoes',
  other: 'Other item',
};

const TYPE_TO_SLUG: Record<string, string> = Object.fromEntries(
  Object.entries(ITEM_TYPE_SLUGS).map(([slug, type]) => [type, slug]),
);

/**
 * The decision search parameters as the router carries them. Every field is
 * optional. The type does not check a value: `journeyFromSearchParams` does.
 */
export interface DecisionSearchParams {
  goal?: string;
  condition?: string;
  intent?: string;
  repairMode?: string;
  items?: string;
  priority?: string;
  travelMode?: string;
  /**
   * The router gives a number for a numeric-looking value such as
   * `location=2134`. `parseDecisionSearchParams` drops that number.
   */
  location?: string;
  /**
   * The router gives a number for `distance=5` and a string for
   * `distance=abc`. Both forms are accepted.
   */
  distance?: string | number;
}

/**
 * Keeps the string fields of the router's search object, and a string or
 * number `distance`.
 *
 * @param raw - The search object from the router. Not mutated. A key other
 *   than the nine in {@link DecisionSearchParams} is ignored.
 * @returns A new object with all nine keys present. A string value is kept
 *   and is not checked, so `''` stays `''`. A value of any other type gives
 *   `undefined`, including a number, a boolean, `null`, and an array. A
 *   repeated key such as `goal=a&goal=b` reaches this function as an array,
 *   so it gives `undefined`. `distance` is the exception: any string or any
 *   number is kept, including `NaN` and `''`. An empty `raw` gives an object
 *   whose nine values are all `undefined`.
 * @throws TypeError when `raw` is `null` or `undefined`. It throws nothing
 *   else for an object.
 * @remarks It does not write and does not read storage. It sets no limit on
 *   the length of a string.
 *
 * @example
 * parseDecisionSearchParams({ goal: 'repair', distance: 5, items: ['x'], location: 2134 });
 * // { goal: 'repair', distance: 5 }. The other seven keys are `undefined`.
 */
export function parseDecisionSearchParams(raw: Record<string, unknown>): DecisionSearchParams {
  const asString = (value: unknown): string | undefined =>
    typeof value === 'string' ? value : undefined;
  const distanceRaw = raw.distance;
  const distance =
    typeof distanceRaw === 'string' || typeof distanceRaw === 'number' ? distanceRaw : undefined;
  return {
    goal: asString(raw.goal),
    condition: asString(raw.condition),
    intent: asString(raw.intent),
    repairMode: asString(raw.repairMode),
    items: asString(raw.items),
    priority: asString(raw.priority),
    travelMode: asString(raw.travelMode),
    location: asString(raw.location),
    distance,
  };
}

function isDecisionGoal(value: string): value is DecisionGoal {
  return (DECISION_GOALS as string[]).includes(value);
}

function isItemCondition(value: string): value is ItemCondition {
  return (ITEM_CONDITIONS as string[]).includes(value);
}

function isItemIntent(value: string): value is ItemIntent {
  return (ITEM_INTENTS as string[]).includes(value);
}

function isRepairMode(value: string): value is RepairMode {
  return (REPAIR_MODES as string[]).includes(value);
}

function isDecisionPriority(value: string): value is DecisionPriority {
  return (DECISION_PRIORITIES as string[]).includes(value);
}

function isTravelMode(value: string): value is TravelMode {
  return (DECISION_TRAVEL_MODES as string[]).includes(value);
}

/**
 * Reads the valid fields from the search parameters into a journey patch.
 *
 * @param search - The parameters, as {@link parseDecisionSearchParams} gives
 *   them. Not mutated.
 * @returns A new patch. A key is present only when its field passes. A
 *   field that is missing or fails is left out, so the caller keeps the stored
 *   value. `{}` is returned when no field passes, and for an empty `search`.
 *   The rules, by field:
 *   - `goal`, `condition`, `intent`, `repairMode`, `priority`, `travelMode`:
 *     the value must be in the matching list, in the same case. The lists are
 *     `DECISION_GOALS`, `ITEM_CONDITIONS`, `ITEM_INTENTS`, `REPAIR_MODES`,
 *     `DECISION_PRIORITIES`, and `DECISION_TRAVEL_MODES`. `Repair`, ` repair`,
 *     and `''` fail.
 *   - `items`: the text is split at commas. Each part is trimmed and lower
 *     cased, and an empty part is dropped. A part that is a key of
 *     {@link ITEM_TYPE_SLUGS} becomes an item with that type, an empty `brand`
 *     and `model`, and a new `id`. The order is kept, and a repeated slug
 *     gives a repeated item. The `items` key is present only when at least one
 *     item remains. A list with no known slug leaves it out, so a bad list
 *     cannot clear a stored list.
 *   - `location`: a string with at least one character after trimming gives
 *     `locationInput`. The value is not trimmed. It is cut to its first 100
 *     UTF-16 code units. A blank string leaves it out.
 *   - `distance`: `Number(distance)` must be 1, 3, 5, 10, or 20, as in
 *     {@link WILLING_DISTANCES}. A string passes when `Number` reads it as one
 *     of those, so `'5'`, `'05'`, `' 5 '`, `'5.0'`, `'5e0'`, and `'0x5'` all
 *     give 5. `''`, `' '`, `'abc'`, 0, 2, 5.5, 7, -5, `NaN`, and `Infinity`
 *     leave it out.
 * @throws TypeError when `search` is `null` or `undefined`. When `items` has a
 *   known slug, it also throws what `createRepairItem` throws, such as a
 *   `crypto.randomUUID()` failure. The error is not caught and no patch is
 *   returned. No other field throws.
 * @remarks It does not read the stored journey and does not write. The
 *   precedence over stored values is applied by {@link hydrateJourneyFromSearch}.
 *   It sets no limit on the count of items or the length of a string, except
 *   the 100 units of `location`. A list of 1000 slugs gave 1000 items.
 *
 *   Each call makes new item `id` values when `crypto.randomUUID` exists.
 *   Without it, `createRepairItem` builds the `id` from the time in
 *   milliseconds. Items made in one call then share an `id`, and so do items
 *   made in the same millisecond.
 *
 *   Limit: the slug lookup also finds inherited object properties. The parts
 *   `constructor` and `__proto__` count as known, and their items have a
 *   `type` that is not a string. `hydrateJourneyFromSearch` then writes the
 *   list without those items. `items=constructor` alone makes the stored list
 *   `[]`.
 *
 * @example
 * journeyFromSearchParams({ goal: 'repair', items: ' Tools, banana', distance: '5', priority: 'fast' });
 * // { goal: 'repair', items: [{ id: '<random UUID>', type: 'Tool', brand: '', model: '' }], willingDistance: 5 }
 */
export function journeyFromSearchParams(search: DecisionSearchParams): Partial<JourneyState> {
  const patch: Partial<JourneyState> = {};

  if (search.goal !== undefined && isDecisionGoal(search.goal)) {
    patch.goal = search.goal;
  }

  if (search.condition !== undefined && isItemCondition(search.condition)) {
    patch.condition = search.condition;
  }

  if (search.intent !== undefined && isItemIntent(search.intent)) {
    patch.intent = search.intent;
  }

  if (search.repairMode !== undefined && isRepairMode(search.repairMode)) {
    patch.repairMode = search.repairMode;
  }

  if (search.items !== undefined) {
    const items: RepairItem[] = search.items
      .split(',')
      .map((slug) => slug.trim().toLowerCase())
      .filter((slug) => slug.length > 0)
      .map((slug) => ITEM_TYPE_SLUGS[slug])
      .filter((type): type is string => Boolean(type))
      .map((type) => ({ ...createRepairItem(), type }));
    if (items.length > 0) patch.items = items;
  }

  if (search.priority !== undefined && isDecisionPriority(search.priority)) {
    patch.priority = search.priority;
  }

  if (search.travelMode !== undefined && isTravelMode(search.travelMode)) {
    patch.travelMode = search.travelMode;
  }

  if (typeof search.location === 'string' && search.location.trim().length > 0) {
    patch.locationInput = search.location.slice(0, 100);
  }

  if (search.distance !== undefined) {
    const distance = Number(search.distance);
    if (Number.isInteger(distance) && WILLING_DISTANCES.includes(distance)) {
      patch.willingDistance = distance;
    }
  }

  return patch;
}

/**
 * Builds the search parameters for a journey.
 *
 * @param state - The journey. Not mutated.
 * @returns A new object. A key is present only for a field that has a value.
 *   The keys:
 *   - `goal`, `condition`, `intent`, `repairMode`, `priority`, `travelMode`:
 *     present when the value is not `undefined` and not `''`. The value is
 *     copied and not checked, so `goal: 'bogus'` gives `goal: 'bogus'`.
 *   - `items`: the slugs of the item types, joined with `,`, in item order. A
 *     repeated type gives a repeated slug. A type with no slug is skipped. The
 *     match is exact, so `tool`, ` Tool`, and `computer or phone` have no slug.
 *     The key is absent when no item has a slug.
 *   - `location`: `locationInput` trimmed. It is absent when the trimmed text
 *     is empty. It is not cut to 100 characters.
 *   - `distance`: `willingDistance` as a number. It is present for any number
 *     that is not `undefined`, including 0 and 7.
 *
 *   The empty journey `{ items: [], locationInput: '' }` gives `{}`. It is the
 *   same for `items` set to `{}`, `''`, or a number: the `items` key is
 *   skipped and nothing throws. The array is not checked.
 * @throws TypeError when `state` is `null` or `undefined`, when it has no
 *   `items`, or when it has no string `locationInput`. A journey that fits
 *   `JourneyState` throws nothing. `items` set to `null` or `undefined` is the
 *   same as no `items`, so it throws. It also throws when `items` is a
 *   non-empty string or any object with a `length` above 0 that is not an
 *   array.
 * @remarks It does not write. The `id`, `brand`, and `model` of an item are
 *   not carried. Each of the six item types in {@link ITEM_TYPE_SLUGS} has a
 *   slug, so it is read back as the same type. It sets no limit on the count
 *   of items or the length of a string.
 *
 *   Limit: the slug lookup also finds property names inherited from
 *   `Object.prototype`, such as `constructor`, `toString`, and `__proto__`. An
 *   item with such a type is not skipped. Its slug is the text of the inherited
 *   value, such as `function Object() { [native code] }` for `constructor`.
 *   {@link journeyFromSearchParams} does not read that text back as an item.
 *
 * @example
 * searchParamsFromJourney({
 *   goal: 'repair',
 *   items: [
 *     { id: 'a', type: 'Tool', brand: 'Acme', model: 'X1' },
 *     { id: 'b', type: 'Zebra', brand: '', model: '' },
 *   ],
 *   locationInput: ' 02131 ',
 *   willingDistance: 5,
 * });
 * // { goal: 'repair', items: 'tools', location: '02131', distance: 5 }
 */
export function searchParamsFromJourney(state: JourneyState): DecisionSearchParams {
  const params: DecisionSearchParams = {};
  if (state.goal) params.goal = state.goal;
  if (state.condition) params.condition = state.condition;
  if (state.intent) params.intent = state.intent;
  if (state.repairMode) params.repairMode = state.repairMode;
  if (state.items.length > 0) {
    const slugs = state.items
      .map((item) => TYPE_TO_SLUG[item.type])
      .filter((slug): slug is string => Boolean(slug));
    if (slugs.length > 0) params.items = slugs.join(',');
  }
  if (state.priority) params.priority = state.priority;
  if (state.travelMode) params.travelMode = state.travelMode;
  if (state.locationInput.trim().length > 0) params.location = state.locationInput.trim();
  if (state.willingDistance !== undefined) params.distance = state.willingDistance;
  return params;
}

/**
 * Merges the valid URL fields into the stored journey.
 *
 * @param search - The parameters, as {@link parseDecisionSearchParams} gives
 *   them. Not mutated.
 * @returns Nothing.
 * @throws What {@link journeyFromSearchParams} throws, before any read or
 *   write. After that, what {@link updateJourneyState} throws, when a write
 *   happens. That is `ReferenceError` when there is no `window`, a storage
 *   error such as a quota error, and what `dispatchEvent` throws. No write
 *   happens when no field is valid, so then it does not throw. A failure to
 *   read storage is not thrown.
 * @remarks A route calls it in `beforeLoad`, so the page renders from the
 *   merged journey. The module header names the nine routes.
 *
 *   The write rule. When {@link journeyFromSearchParams} gives `{}`, it does
 *   not read or write storage and fires no event. Otherwise it merges the
 *   patch over the stored journey. It writes through `updateJourneyState`
 *   only when the merged journey differs from the stored one when both are
 *   written as JSON. An identical value, such as `goal=repair` for a stored
 *   goal of `repair`, does not write and fires no event.
 *
 *   `items` writes on every call, because each URL item has a new random `id`.
 *   The URL list replaces the stored list, including the `id`, `brand`, and
 *   `model` of each stored item. A stored `brand` of `Acme` is lost when the
 *   URL has `items=tools`. Without `crypto.randomUUID`, the `id` repeats within
 *   one millisecond. A repeated `items=tools` over an identical stored list
 *   then writes nothing.
 *
 *   Damaged storage, as {@link getJourneyState} defines it. Stored text that
 *   is not valid JSON, or not a JSON object, reads as the empty journey. A
 *   valid URL field is then written into an empty journey, and the write
 *   replaces the damaged value.
 *
 *   A stored object with one invalid field keeps its other fields, and the
 *   invalid field reads as missing. A URL field that leaves the read journey
 *   unchanged writes nothing, so the invalid stored field stays in storage.
 *   Any other valid field writes the read journey without it.
 *
 *   Read failure. When `sessionStorage.getItem` throws, the stored journey
 *   reads as empty and the error does not reach the caller. A valid field is
 *   written into an empty journey, so the unreadable value is replaced and
 *   the event fires. When no field is valid, nothing is read.
 *
 *   Failure residue. When `setItem` throws, the stored journey stays as it
 *   was, no event fires, and the error reaches the caller. When creating or
 *   dispatching the event throws, the new journey is already stored and the
 *   error reaches the caller.
 *
 *   The event is a plain `Event`, not a `CustomEvent`. It is named
 *   `boston-repair-journey-change`, and `window` is its target. It has no
 *   payload and does not bubble. A write fires it once.
 *
 *   A listener sees the new journey already stored, because the write comes
 *   before the event. A listener error does not reach the caller of this
 *   function. Node reports it as an uncaught exception. A browser was not run.
 *
 *   Overlap. The read, the merge, and the write run in one synchronous step,
 *   so two calls in one tab do not interleave. Each tab has its own storage.
 *
 *   Reentrancy. A listener can call it again, after the first write and inside
 *   the first event. The inner call merges over the first write, and its event
 *   reaches the listener. The first call returns last. With `{ goal: 'repair' }`
 *   first and a listener that calls `{ priority: 'time' }`, storage ends with
 *   both.
 *
 * @example
 * // storage holds {"goal":"repair","items":[],"locationInput":"","willingDistance":5}
 * hydrateJourneyFromSearch({ goal: 'reuse', priority: 'fast' });
 * // storage holds {"goal":"reuse","items":[],"locationInput":"","willingDistance":5}
 * // `priority: 'fast'` is not valid, so it is ignored. The distance stays.
 */
export function hydrateJourneyFromSearch(search: DecisionSearchParams): void {
  const patch = journeyFromSearchParams(search);
  if (Object.keys(patch).length === 0) return;
  const current = getJourneyState();
  const merged: JourneyState = { ...current, ...patch };
  if (JSON.stringify(merged) !== JSON.stringify(current)) {
    updateJourneyState(patch);
  }
}
