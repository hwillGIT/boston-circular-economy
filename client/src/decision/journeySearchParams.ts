/**
 * Converts the journey to and from URL search parameters, and sets which of
 * the two wins.
 *
 * The URL is the form that a visitor can share.
 *
 * - A valid URL value replaces the stored value of that field. Each field is
 *   decided on its own. `items` is one field: a valid list sets the item types,
 *   and each item keeps the stored details of its type.
 * - A missing or invalid URL value is ignored, and the stored value stays.
 *   One exception, for `items`, is stated in `journeyFromSearchParams`.
 */

import {
  createRepairItem,
  firstIncompleteRoute,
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
 * Lists the allowed values of `willingDistance`, in miles.
 */
export const WILLING_DISTANCES = [1, 3, 5, 10, 20];

/**
 * Maps each of the six lower-case item-type slugs to its item type.
 * `television` is `Television`, so a link can name it. Each type has one slug,
 * so the map reverses one to one.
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
 * Carries the decision search parameters as the router holds them. Every
 * field is optional.
 */
export interface DecisionSearchParams {
  goal?: string;
  condition?: string;
  intent?: string;
  repairMode?: string;
  items?: string;
  priority?: string;
  travelMode?: string;
  location?: string;
  distance?: string | number;
}

/**
 * Keeps the string fields of the router's search object, and a string or
 * number `distance`.
 *
 * @param raw - The search object from the router. The input stays unchanged.
 *   The result holds exactly the nine keys of {@link DecisionSearchParams}.
 * @returns A new object with all nine keys present. A string value is kept, so
 *   `''` stays `''`. A value of any other type gives `undefined`. A repeated
 *   key such as `goal=a&goal=b` reaches this function as an array, so it gives
 *   `undefined`. `distance` is the exception: any string or any number is kept,
 *   including `NaN` and `''`.
 * @throws TypeError when `raw` is `null` or `undefined`.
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
 *   them. The input stays unchanged.
 * @returns A new patch. A key is present only when its field passes. `{}` is
 *   returned when no field passes, and for an empty `search`. The rules, by
 *   field:
 *   - `goal`, `condition`, `intent`, `repairMode`, `priority`, `travelMode`:
 *     the value must be in the matching list, in the same case. `Repair`,
 *     ` repair`, and `''` fail.
 *   - `items`: the text is split at commas. Each part is trimmed and lower
 *     cased, and an empty part is dropped. A part that is a key of
 *     {@link ITEM_TYPE_SLUGS} becomes an item with that type, an empty `brand`
 *     and `model`, and a new `id`. The order is kept, and a repeated slug gives
 *     a repeated item. The `items` key is present only when at least one item
 *     remains. A list with no known slug leaves `items` out, so the stored list
 *     stays.
 *   - `location`: a string with at least one character after trimming gives
 *     `locationInput`. The value keeps its leading and trailing spaces. It is
 *     cut to its first 100 UTF-16 code units. A blank string leaves it out.
 *   - `distance`: `Number(distance)` must be in {@link WILLING_DISTANCES}. A
 *     string passes when `Number` reads it as one of those, so `'5'` and
 *     `' 5 '` give 5. `''`, `'abc'`, 5.5, and `Infinity` leave it out.
 * @throws TypeError when `search` is `null` or `undefined`. When `items` has a
 *   known slug, it also throws what `createRepairItem` throws, such as a
 *   `crypto.randomUUID()` failure. The error reaches the caller.
 *
 *   Each call makes new item `id` values.
 *
 *   Limit: the slug lookup also finds inherited object properties. The parts
 *   `constructor` and `__proto__` count as known, and their items have a `type`
 *   that is not a string.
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
 * @param state - The journey. The input stays unchanged.
 * @returns A new object. A key is present only for a field that has a value.
 *   The keys:
 *   - `goal`, `condition`, `intent`, `repairMode`, `priority`, `travelMode`:
 *     present when the value is not `undefined` and not `''`. The value is
 *     copied as it is, so `goal: 'bogus'` gives `goal: 'bogus'`.
 *   - `items`: the slugs of the item types, joined with `,`, in item order. A
 *     repeated type gives a repeated slug. A type with no slug is skipped. The
 *     match is exact, so `tool`, ` Tool`, and `computer or phone` have no slug.
 *     The key is absent when no item has a slug.
 *   - `location`: `locationInput` trimmed. It is absent when the trimmed text
 *     is empty. It keeps its full length after trimming.
 *   - `distance`: `willingDistance` as a number. It is present for any number
 *     that is not `undefined`, including 0 and 7.
 *
 *   The empty journey `{ items: [], locationInput: '' }` gives `{}`. It is the
 *   same for `items` set to `{}`, `''`, or a number: the `items` key is
 *   skipped.
 * @throws TypeError when `state` is `null` or `undefined`, when it has no
 *   `items`, or when it has no string `locationInput`. It also throws when
 *   `items` is a non-empty string or any object with a `length` above 0 that is
 *   not an array.
 * @remarks The URL carries the type of each item. Each of the six item types in
 *   {@link ITEM_TYPE_SLUGS} has a slug, so it is read back as the same type.
 *
 *   Limit: the slug lookup also finds property names inherited from
 *   `Object.prototype`, such as `constructor`, `toString`, and `__proto__`. An
 *   item with such a type gets a slug. Its slug is the text of the inherited
 *   value, such as `function Object() { [native code] }` for `constructor`.
 *   {@link journeyFromSearchParams} drops that text on read-back.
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
 * Gives the search parameters that put the journey in a bare `/results` address.
 *
 * @param search - The parameters of the page URL. The object stays unchanged.
 * @param journey - The stored journey. The object stays unchanged.
 * @returns {@link searchParamsFromJourney} of `journey` when every value of `search` is `undefined`
 *   and `journey` has every answer. Otherwise `undefined`.
 *
 * @example
 * sharedResultsSearch({}, { items: [], locationInput: '' }); // undefined
 */
export function sharedResultsSearch(
  search: DecisionSearchParams,
  journey: JourneyState,
): DecisionSearchParams | undefined {
  const bare = Object.values(search).every((value) => value === undefined);
  return bare && firstIncompleteRoute(journey) === null
    ? searchParamsFromJourney(journey)
    : undefined;
}

// The URL holds item types only. Each stored item serves one URL item, so two items of one type
// keep their own details.
function keepItemDetails(fromUrl: RepairItem[], stored: RepairItem[]): RepairItem[] {
  const unused = [...stored];
  return fromUrl.map((item) => {
    const index = unused.findIndex((candidate) => candidate.type === item.type);
    return index < 0 ? item : unused.splice(index, 1)[0];
  });
}

/**
 * Merges the valid URL fields into the stored journey.
 *
 * @param search - The parameters, as {@link parseDecisionSearchParams} gives
 *   them. The input stays unchanged.
 * @returns Nothing.
 * @throws What {@link journeyFromSearchParams} throws, before any read or
 *   write. After that, what {@link updateJourneyState} throws, when a write
 *   happens.
 * @remarks The steps run in this order:
 *   1. Builds the patch from `search` with {@link journeyFromSearchParams}. A
 *      throw here ends the call before any read or write.
 *   2. When the patch is `{}`, the function returns. Storage and events stay as
 *      they were.
 *   3. {@link getJourneyState} reads the stored journey. Damaged storage, as
 *      that function defines it, and a `sessionStorage.getItem` throw both read
 *      as the empty journey.
 *   4. Each URL item takes the first unused stored item of the same type, with
 *      its `id`, `brand`, and `model`. The patch is then merged over the read
 *      journey.
 *   5. When the merged journey and the read journey give the same JSON, the
 *      function returns without a write.
 *   6. Otherwise {@link updateJourneyState} writes the patch, and the event
 *      fires once.
 *
 *   A URL item with no unused stored item of its type is new, with an empty
 *   `brand` and `model`. A stored item that the URL leaves out is dropped.
 *
 *   Step 3 reads damaged or unreadable storage as the empty journey, so a
 *   valid URL field is written into an empty journey. The write replaces the
 *   damaged value, and the event fires.
 *
 *   Step 5 compares the read journey as it is. A URL field that leaves the read
 *   journey unchanged skips the write, so an invalid stored field stays in
 *   storage. Any other valid field writes the read journey without it.
 *
 *   Failure residue. When `setItem` throws, the stored journey stays as it was
 *   and the error reaches the caller. When creating or dispatching the event
 *   throws, the new journey is already stored and the error reaches the caller.
 *
 *   The event is a plain `Event`. `window` is its target. A write fires it
 *   once.
 *
 *   A listener sees the new journey already stored, because the write comes
 *   before the event. A listener error is reported as an uncaught exception.
 *
 *   Overlap. The read, the merge, and the write run in one synchronous step, so
 *   two calls in one tab run one after the other.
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
 * // With a stored `Tool` of brand `Acme`, `{ items: 'tools' }` keeps the brand.
 */
export function hydrateJourneyFromSearch(search: DecisionSearchParams): void {
  const patch = journeyFromSearchParams(search);
  if (Object.keys(patch).length === 0) return;
  const current = getJourneyState();
  if (patch.items) patch.items = keepItemDetails(patch.items, current.items);
  const merged: JourneyState = { ...current, ...patch };
  if (JSON.stringify(merged) !== JSON.stringify(current)) {
    updateJourneyState(patch);
  }
}

/**
 * Saves the valid URL fields to the stored journey and reports a rejected write.
 *
 * @param search - The parameters, as {@link parseDecisionSearchParams} gives them. The input stays
 *   unchanged.
 * @returns `false` when {@link hydrateJourneyFromSearch} throws, such as when a full or blocked store
 *   rejects the write. Otherwise `true`, which includes a link that needs no write.
 *
 * @example
 * // storage holds a goal of 'repair' and rejects each write
 * saveSharedSearch({ goal: 'reuse' }); // false
 * saveSharedSearch({ goal: 'repair' }); // true
 */
export function saveSharedSearch(search: DecisionSearchParams): boolean {
  try {
    hydrateJourneyFromSearch(search);
    return true;
  } catch {
    return false;
  }
}
