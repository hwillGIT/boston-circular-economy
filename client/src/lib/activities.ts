/** Groups the service activities of the shared data model by what a visitor wants to do. */

/** Names a choice on `/search`. */
export type ServiceType = 'repair' | 'reuse' | 'donate';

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
