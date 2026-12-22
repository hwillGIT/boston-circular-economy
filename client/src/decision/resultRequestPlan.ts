/**
 * Decides which providers a journey asks the locations API for, as activity lists.
 *
 * A goal or a service type maps to a list of activity names. The results page sends the goal list in
 * one `getLocations` call. The reuse list lives here once, so the request and `optionAdapter.ts` read
 * one set of eight activities.
 */

import type { DecisionGoal } from './journeyState';
import type { ItemCategory, ServiceType } from './searchParams';

/**
 * Describes one entry of the activity list for a goal. The results page sends the `activity` values in one
 * `getLocations` call with `all=true`.
 */
export interface ResultQuery {
  /** Names the activity to match, such as `repair_free`. */
  activity: string;
  /** Caps the result count: 100, or 25 for each `circular` entry. */
  limit: number;
}

/**
 * Describes one way a working item finds its next use.
 */
export interface ReuseActivity {
  /** Names the stored activity. */
  activity: string;
  /** Labels what the visitor does. */
  userWords: string;
  /** States what a provider that offers the activity does. `reuseActivitySentence` joins these phrases. */
  placeWords: string;
}

/**
 * Lists the eight reuse activities, in display order.
 *
 * @remarks
 * `optionAdapter.ts` keeps a service for the `reuse` goal when its activity is in this list, and
 * `ReuseCoverage` lists one row for each entry. Refill sits in the list as the eighth entry, so a
 * `reuse` journey asks for it and shows it with its own row.
 */
export const REUSE_ACTIVITIES: ReuseActivity[] = [
  { activity: 'donation_drop', userWords: 'Drop off a donation', placeWords: 'takes donations dropped off' },
  { activity: 'donation_pick', userWords: 'Have a donation picked up', placeWords: 'picks up donations' },
  { activity: 'resale_buy', userWords: 'Buy a used item', placeWords: 'sells used items' },
  { activity: 'resale_sell', userWords: 'Sell a used item', placeWords: 'buys used items' },
  { activity: 'borrowing', userWords: 'Borrow an item', placeWords: 'lets you borrow items' },
  { activity: 'renting', userWords: 'Rent an item', placeWords: 'rents items out' },
  { activity: 'lending', userWords: 'Lend an item out', placeWords: 'lends items out' },
  { activity: 'refill', userWords: 'Refill a container', placeWords: 'refills containers' },
];

/** Feeds the `reuse` service type of `/search` with the eight activity names of `REUSE_ACTIVITIES`. */
export const REUSE_ACTIVITY_NAMES: string[] = REUSE_ACTIVITIES.map((entry) => entry.activity);

/**
 * Maps each service type of the `/search` route to its activities.
 *
 * @remarks
 * `repair` maps to `repair_free` and `repair_paid`. `reuse` maps to the same array as
 * `REUSE_ACTIVITY_NAMES`, which includes the two donation activities. `donate` maps to
 * `donation_drop` and `donation_pick`, so a donation appears under both `reuse` and `donate`.
 */
export const SERVICE_TYPE_ACTIVITIES: Record<ServiceType, string[]> = {
  repair: ['repair_free', 'repair_paid'],
  reuse: REUSE_ACTIVITY_NAMES,
  donate: ['donation_drop', 'donation_pick'],
};

/**
 * Describes one entry of the activity list for a service type. It adds an optional item category to a
 * `ResultQuery`.
 */
export interface SearchQuery {
  activity: string;
  /** Narrows the activity to one item category. `undefined` leaves the entry unfiltered. */
  category?: string;
  limit: number;
}

/**
 * Builds the activity list for a service type, one entry for each of its activities.
 *
 * @param serviceType - `repair`, `reuse`, or `donate`.
 * @param category - The item category copied onto every entry. Optional. Defaults to `undefined`.
 * @returns A new array of `{ activity, category, limit: 100 }` in the order of
 *   `SERVICE_TYPE_ACTIVITIES[serviceType]`. `donate` gives 2 entries, `repair` gives 2, and `reuse`
 *   gives 8.
 *
 * @example
 * resultQueriesForServiceType('repair', 'tools');
 * // [{ activity: 'repair_free', category: 'tools', limit: 100 },
 * //  { activity: 'repair_paid', category: 'tools', limit: 100 }]
 * resultQueriesForServiceType('donate').length; // 2
 */
export function resultQueriesForServiceType(
  serviceType: ServiceType,
  category?: ItemCategory,
): SearchQuery[] {
  return SERVICE_TYPE_ACTIVITIES[serviceType].map((activity) => ({
    activity,
    category,
    limit: 100,
  }));
}

/**
 * Builds the activity list for a journey goal.
 *
 * @param goal - The journey goal. Optional. An absent or unknown goal takes the `repair` branch.
 * @returns A new array of entries, by goal:
 *   - `reuse`: the eight reuse activities, each with `limit` 100.
 *   - `circular`: each activity that `adaptRepairOptions` keeps for this goal, each with `limit` 25.
 *     The six are `donation_drop`, `donation_pick`, `resale_buy`, `resale_sell`, `renting`, and
 *     `lending`.
 *   - `recycle`: one entry for `recycle` with `limit` 100.
 *   - `repair`, `undefined`, and any other value: `repair_free` and `repair_paid`, each with `limit` 100.
 * @remarks The results page joins the `activity` values of the entries into one comma list and
 *   requests every match in one `getLocations` call.
 *
 * @example
 * resultQueriesForGoal('recycle'); // [{ activity: 'recycle', limit: 100 }]
 * resultQueriesForGoal(); // [{ activity: 'repair_free', limit: 100 }, { activity: 'repair_paid', limit: 100 }]
 * resultQueriesForGoal('circular').map((entry) => entry.activity);
 * // ['donation_drop', 'donation_pick', 'resale_buy', 'resale_sell', 'renting', 'lending']
 */
export function resultQueriesForGoal(goal?: DecisionGoal): ResultQuery[] {
  switch (goal) {
    case 'reuse':
      // The whole reuse set, so every activity keeps its own entry.
      return REUSE_ACTIVITY_NAMES.map((activity) => ({ activity, limit: 100 }));
    case 'circular':
      return [
        { activity: 'donation_drop', limit: 25 },
        { activity: 'donation_pick', limit: 25 },
        { activity: 'resale_buy', limit: 25 },
        { activity: 'resale_sell', limit: 25 },
        { activity: 'renting', limit: 25 },
        { activity: 'lending', limit: 25 },
      ];
    case 'recycle':
      // One entry for the `recycle` activity, which `optionAdapter.ts` matches as `Recycling option`.
      return [{ activity: 'recycle', limit: 100 }];
    default:
      // Repair, and the fallback for an absent goal. Each entry names a limit of 100.
      return [
        { activity: 'repair_free', limit: 100 },
        { activity: 'repair_paid', limit: 100 },
      ];
  }
}
