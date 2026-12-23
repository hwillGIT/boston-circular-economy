/**
 * @fileoverview journeySearchParams.ts
 *
 * Writes the visitor's answers into the web address, and reads them back out.
 *
 * This is what makes a results page something you can share. Send the link to a friend, and
 * they see the same list without answering a single question. When the address and the notepad
 * disagree, the address wins, since that is what the visitor just opened.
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

/** Every goal an address may name. */
export const DECISION_GOALS: DecisionGoal[] = ['repair', 'reuse', 'circular', 'recycle'];
/** Every priority an address may name. */
export const DECISION_PRIORITIES: DecisionPriority[] = ['money', 'time'];
/** Every way of getting around that an address may name. */
export const DECISION_TRAVEL_MODES: TravelMode[] = ['walk', 'transit', 'bike', 'drive'];
/** Every kind of repair place that an address may name. */
export const REPAIR_MODES: RepairMode[] = ['event', 'shop'];
/** Every condition an address may name. */
export const ITEM_CONDITIONS: ItemCondition[] = ['working', 'broken'];
/** Every plan for the item that an address may name. */
export const ITEM_INTENTS: ItemIntent[] = ['keep', 'pass-on'];
/** The distances a visitor can choose from, in miles. */
export const WILLING_DISTANCES = [1, 3, 5, 10, 20];

/**
 * Short names for the kinds of items, which look tidy in an address: `clothing` stands for
 * "Clothing or textiles".
 */
export const ITEM_TYPE_SLUGS: Record<string, string> = {
  clothing: 'Clothing or textiles',
  tools: 'Tool',
  electronics: 'Computer or phone',
  television: 'Television',
  shoes: 'Shoes',
  other: 'Other item',
};

/** The same list turned around, for writing an address. */
const TYPE_TO_SLUG: Record<string, string> = Object.fromEntries(
  Object.entries(ITEM_TYPE_SLUGS).map(([slug, type]) => [type, slug]),
);

/** Everything our address can hold about the questions, before anyone has checked it. */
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
 * Picks our answers out of the address and ignores the rest. Whether they make sense is checked
 * afterwards.
 */
export function parseDecisionSearchParams(raw: Record<string, unknown>): DecisionSearchParams {
  /** Keeps a value only when it is text. */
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

/**
 * Checks that a word is one of our goals. The five checks below do the same for the other
 * questions, so a mistyped address can never put a made-up answer on the notepad.
 */
function isDecisionGoal(value: string): value is DecisionGoal {
  return (DECISION_GOALS as string[]).includes(value);
}

/** Checks that a word is a condition we know. */
function isItemCondition(value: string): value is ItemCondition {
  return (ITEM_CONDITIONS as string[]).includes(value);
}

/** Checks that a word is a plan we know. */
function isItemIntent(value: string): value is ItemIntent {
  return (ITEM_INTENTS as string[]).includes(value);
}

/** Checks that a word is a kind of repair place we know. */
function isRepairMode(value: string): value is RepairMode {
  return (REPAIR_MODES as string[]).includes(value);
}

/** Checks that a word is a priority we know. */
function isDecisionPriority(value: string): value is DecisionPriority {
  return (DECISION_PRIORITIES as string[]).includes(value);
}

/** Checks that a word is a way of getting around we know. */
function isTravelMode(value: string): value is TravelMode {
  return (DECISION_TRAVEL_MODES as string[]).includes(value);
}

/**
 * Turns an address into answers for the notepad. Anything we do not recognize is left out, so
 * the visitor is asked for it.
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
 * Turns the notepad into an address. Questions without an answer are left out, which keeps
 * links short.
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
 * Fills in a bare `/results` address from the notepad, so the visitor can copy a link that
 * works for others too. An address that already says something is left alone.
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

/**
 * Puts the brand and model back on items that came from an address. An address only names the
 * kind of item, and it would be a shame to lose what the visitor typed.
 */
function keepItemDetails(fromUrl: RepairItem[], stored: RepairItem[]): RepairItem[] {
  const unused = [...stored];
  return fromUrl.map((item) => {
    const index = unused.findIndex((candidate) => candidate.type === item.type);
    return index < 0 ? item : unused.splice(index, 1)[0];
  });
}

/**
 * Copies the answers in the address onto the notepad. When they are already there, it does
 * nothing, so the page does not redraw for no reason.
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
 * Does the same, and says whether it worked. A browser that refuses to store anything makes it
 * `false`.
 */
export function saveSharedSearch(search: DecisionSearchParams): boolean {
  try {
    hydrateJourneyFromSearch(search);
    return true;
  } catch {
    return false;
  }
}
