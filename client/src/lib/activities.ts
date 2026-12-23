/**
 * @fileoverview activities.ts
 *
 * Sorts everything a place can do into the three things a visitor comes for: repair, reuse, or
 * donate.
 */

/** What a visitor wants, in the words of the search page. */
export type ServiceType = 'repair' | 'reuse' | 'donate';

/**
 * One way to give a working item a second life, said three times: for the computer, for the
 * visitor, and for the place.
 */
export interface ReuseActivity {
  /** The name in our data, such as `donation_drop`. */
  activity: string;
  /** What the visitor does, such as "Drop off a donation". */
  userWords: string;
  /**
   * What the place does, such as "takes donations dropped off". These join up into a sentence
   * about a place.
   */
  placeWords: string;
}

/**
 * The eight ways to reuse something, in the order the screens list them.
 *
 * Every reuse screen reads this one list, so adding a ninth way here adds it everywhere.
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

/** Just the data names from the list above, for asking the server. */
export const REUSE_ACTIVITY_NAMES: string[] = REUSE_ACTIVITIES.map((entry) => entry.activity);

/**
 * Which services count for each choice on the search page.
 *
 * Donating also counts as reuse, so a donation center shows up under both.
 */
export const SERVICE_TYPE_ACTIVITIES: Record<ServiceType, string[]> = {
  repair: ['repair_free', 'repair_paid'],
  reuse: REUSE_ACTIVITY_NAMES,
  donate: ['donation_drop', 'donation_pick'],
};
