/**
 * Defines shared location types for the client, and the pure functions
 * that derive cost, display text, and the UI `Location` from an API record.
 *
 * Data flows in one direction: an API record (`MergedLocation`) goes
 * through `normalizeLocation` and becomes a `Location`. The cost
 * functions below read a service list. The label and colour tables
 * turn a location type or an activity into display words.
 */

/** Identifies a provider. The merge job gives each provider a UUID. */
export type LocationId = string;

/** Tells whether a value from a link can be a provider id. */
export function isLocationId(value: unknown): value is LocationId {
  return typeof value === 'string' && /^[\w-]+$/.test(value);
}

/**
 * Describes a place record as the locations API returns it, in the flat wire shape.
 *
 * One record stands for one place, built from one or more source
 * records. Coordinates arrive as `lat` and `lon`; `normalizeLocation`
 * renames `lon` to `lng`. Timestamps are strings.
 */
export interface MergedLocation {
  id: LocationId;
  /** Names the source of the place, as its key. Absent when the response carries no source. */
  data_source?: string;
  /** Lists every source record of this place, as key pairs. Absent when the response carries no source list. */
  sources?: { data_source: string; data_source_id: string }[];
  name: string;
  lat: number;
  lon: number;
  street?: string;
  city?: string;
  state?: string;
  postcode?: string;
  phone?: string;
  website?: string;
  opening_hours?: string;
  rating?: number;
  review_count?: number;
  last_verified?: string;
  /** Lists the services of the place, present when the response joins them. */
  services?: Service[];
  /** Measures the straight-line distance in miles to the search centre. Absent when the response carries no distance. */
  distance_miles?: number;
}

/** Aliases `MergedLocation`, the type of the API record. */
export type LocationRaw = MergedLocation;

/** Describes one service of a place: an activity on an item category. */
export interface Service {
  id: number;
  location_id: LocationId;
  activity: string;
  item_category: string;
  /** States the cost to the user: `'free'` or `'paid'`. `null` or absent means
   * no cost is recorded, and `tierForActivity` then supplies one. */
  cost_tier?: string | null;
  description?: string;
}

/** Names what a provider costs, from all of its services at once.
 * `'mixed'` means some services are free and some are paid. */
export type CostKind = 'free' | 'paid' | 'mixed' | 'unknown';

/**
 * Returns the cost of one activity, from the activity name alone.
 *
 * @param activity - A stored activity value such as `repair_free`.
 * @returns `'free'` for `repair_free` and any value that starts with
 *   `donation_`. `'paid'` for `repair_paid`, `resale_buy`, and `renting`.
 *   `undefined` for every other value, which reads as "cost to confirm".
 *
 * @example
 * tierForActivity('donation_drop'); // 'free'
 * tierForActivity('renting'); // 'paid'
 * tierForActivity('resale_sell'); // undefined
 */
export function tierForActivity(activity: string): 'free' | 'paid' | undefined {
  if (activity === 'repair_free' || activity.startsWith('donation_')) return 'free';
  if (activity === 'repair_paid' || activity === 'resale_buy' || activity === 'renting')
    return 'paid';
  return undefined;
}

/**
 * @param services - The services of one place. An absent list counts as empty.
 * @returns The kind, decided in this order:
 *   1. `'unknown'` for an empty list, or when any service has no cost.
 *   2. `'mixed'` when both `'free'` and `'paid'` appear.
 *   3. `'free'` or `'paid'` when every service has that cost.
 * @remarks
 * A service's cost is its `cost_tier`, or `tierForActivity` of its
 * activity when `cost_tier` is `null` or absent. A `cost_tier` of
 * `''` or any value other than `'free'` and `'paid'` is an unknown cost.
 * One service with an unknown cost makes the whole set unknown, so a
 * partly priced set reads as unknown.
 *
 * @example
 * const svc = (activity: string, cost_tier?: string | null) =>
 *   ({ id: 1, location_id: 1, activity, item_category: 'x', cost_tier });
 * costKindForServices([svc('repair_free'), svc('repair_paid')]); // 'mixed'
 * costKindForServices([svc('repair_free'), svc('mystery')]); // 'unknown'
 * costKindForServices([svc('repair_free', 'paid')]); // 'paid'
 * costKindForServices(undefined); // 'unknown'
 */
export function costKindForServices(services: Service[] | undefined): CostKind {
  const tiers = (services ?? []).map(
    (service) => service.cost_tier ?? tierForActivity(service.activity),
  );
  if (tiers.length === 0 || tiers.some((tier) => tier !== 'free' && tier !== 'paid'))
    return 'unknown';
  const hasFree = tiers.includes('free');
  const hasPaid = tiers.includes('paid');
  if (hasFree && hasPaid) return 'mixed';
  return hasFree ? 'free' : 'paid';
}

/**
 * Returns the display line for the verification date of a provider.
 *
 * @param lastVerified - A date as `YYYY-MM-DD`, or an empty value.
 * @returns A line that starts with `Last checked: `. The rest, by case:
 *   1. `not recorded` for `undefined`, `null`, and `''`.
 *   2. The calendar date in `en-US` long form for a `Date` that parses
 *      from `${lastVerified}T00:00:00` in local time.
 *   3. The stored text for a value that does not parse.
 * @remarks
 * The plain date states the verification day and stays valid between
 * visits. In Node 24 (V8) a day that is missing from its month rolls into
 * the next month. Other engines may report an invalid date for it. A
 * value with a time part, such as a full timestamp, fails to parse and
 * shows as stored.
 *
 * @example
 * formatLastVerified('2020-10-14'); // 'Last checked: October 14, 2020'
 * formatLastVerified(undefined); // 'Last checked: not recorded'
 * formatLastVerified('2020-02-30'); // 'Last checked: March 1, 2020'
 * formatLastVerified('2020-13-01'); // 'Last checked: 2020-13-01'
 * formatLastVerified('2020-10-14T09:30:00Z'); // 'Last checked: 2020-10-14T09:30:00Z'
 */
export function formatLastVerified(lastVerified: string | null | undefined): string {
  if (!lastVerified) return 'Last checked: not recorded';
  const parsed = new Date(`${lastVerified}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return `Last checked: ${lastVerified}`;
  return `Last checked: ${parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })}`;
}

/** Describes a place as the UI reads it, built from a `MergedLocation` by `normalizeLocation`. */
export interface Location {
  id: LocationId;
  name: string;
  address: string;
  lat: number;
  lng: number;
  /** Holds the cost kind of the place or `'bcyf'`: one of `'bcyf'`, `'community'`,
   * `'professional'`, `'mixed'`, `'unknown'`. */
  type: string;
  /** Lists the distinct activities of the services, in order of first appearance. */
  activities: string[];
  /** `'free'` or `'paid'` when every service agrees. Absent for mixed and unknown places. */
  cost_tier?: string;
  hours?: string;
  phone?: string;
  website?: string;
  rating?: number;
  review_count?: number;
  description?: string;
  features?: string[];
  source?: string;
  co2_saved?: number;
  credits?: number;
  helped_count?: number;
  /** Holds the `line` key of the nearest MBTA station, from `findNearestStation`. */
  mbta_line?: string;
  mbta_station?: string;
  /** Counts whole minutes of walking to `mbta_station`, at 80 m per minute, from `findNearestStation`. */
  walk_minutes?: number;
  material_categories?: string[];
  services?: Service[];
  last_verified?: string;
  /** Measures the straight-line distance in miles to the search centre, from `distance_miles`. */
  distanceMiles?: number;
  /** Lists every source record of this place, from `sources`. */
  sources?: { data_source: string; data_source_id: string }[];
}

/**
 * Builds the UI `Location` from an API record.
 *
 * @param raw - The API record. The object stays unchanged.
 * @returns A new `Location`. Fields derive in this way:
 *   - `name` is `raw.name`, or `Unknown Location` when it is empty.
 *   - `address` joins the non-empty `street`, `city`, `state`, and
 *     `postcode` with `, `, or is `Address not available` when all are empty.
 *   - `lng` is `raw.lon`.
 *   - `type` comes from the rule of `inferType`.
 *   - `activities` follows its field rule, and is `[]` without services.
 *   - `cost_tier` follows its field rule.
 *   - `hours`, `source`, and `distanceMiles` come from `opening_hours`,
 *     `data_source`, and `distance_miles`.
 *   - `phone`, `website`, `rating`, `review_count`, `services`,
 *     `last_verified`, and `sources` copy the record field of the same name.
 *
 * @example
 * normalizeLocation({
 *   id: 'a1', data_source: 'osm', name: 'Goodwill', lat: 42.3, lon: -71.1,
 * });
 * // { id: 'a1', name: 'Goodwill', address: 'Address not available',
 * //   lat: 42.3, lng: -71.1, type: 'unknown', activities: [], source: 'osm' }
 */
export function normalizeLocation(raw: MergedLocation): Location {
  // Step 1: join the address parts that have text.
  const addressParts = [raw.street, raw.city, raw.state, raw.postcode].filter(Boolean);
  // Step 2: collect the distinct activities, which step 4 stores.
  const activities = raw.services ? [...new Set(raw.services.map((s) => s.activity))] : [];
  // Step 3: set a tier only when every service agrees, because the tier
  // of one service would misstate the others. Mixed and unknown places
  // get none.
  const kind = costKindForServices(raw.services);
  const costTier = kind === 'free' || kind === 'paid' ? kind : undefined;

  // Step 4: build the result from the values of steps 1 to 3 and the
  // record fields.
  return {
    id: raw.id,
    name: raw.name || 'Unknown Location',
    address: addressParts.join(', ') || 'Address not available',
    lat: raw.lat,
    lng: raw.lon, // The API field is `lon`, the UI field is `lng`.
    type: inferType(raw),
    activities,
    cost_tier: costTier,
    hours: raw.opening_hours,
    phone: raw.phone,
    website: raw.website,
    rating: raw.rating,
    review_count: raw.review_count,
    source: raw.data_source,
    services: raw.services,
    last_verified: raw.last_verified,
    distanceMiles: raw.distance_miles,
    sources: raw.sources,
  };
}

/** Returns `'bcyf'` for a Boston Centers for Youth & Families (BCYF)
 * source or a name that contains `bcyf` in any case. Otherwise the type
 * follows the cost kind of all services:
 * free is `'community'`, paid is `'professional'`, mixed is `'mixed'`,
 * unknown is `'unknown'`. */
function inferType(raw: LocationRaw): string {
  if (raw.data_source === 'bcyf' || raw.name?.toLowerCase().includes('bcyf')) {
    return 'bcyf';
  }
  const kind = costKindForServices(raw.services);
  if (kind === 'free') return 'community';
  if (kind === 'paid') return 'professional';
  if (kind === 'mixed') return 'mixed';
  return 'unknown';
}

/** Records one logged action of the user, optionally tied to a location. */
export interface Activity {
  id: number;
  date: string;
  action: string;
  item: string;
  location_id?: LocationId;
  location_name?: string;
  /** Measures the CO2 prevented, in kg. */
  co2_saved: number;
  savings: number;
  credits: number;
  notes?: string;
}

/** Totals the impact over a set of activities: the count of entries, and the
 * sums of `co2_saved` (kg), `savings`, and `credits`. */
export interface ImpactStats {
  items_diverted: number;
  co2_prevented: number;
  money_saved: number;
  credits_earned: number;
}

/** Describes one option of the transit line filter: a `key`, its `label`, and its CSS `color`. */
export interface MBTALine {
  key: string;
  label: string;
  color: string;
}

/** Lists the transit line filter options, each with a `key`, a `label`, and a CSS `color`. */
export const MBTA_LINES: MBTALine[] = [
  { key: 'all', label: 'All MBTA Lines', color: '#64748B' },
  { key: 'orange', label: 'Orange Line', color: '#ED8B00' },
  { key: 'red', label: 'Red Line', color: '#DA291C' },
  { key: 'green', label: 'Green Line', color: '#00843D' },
  { key: 'blue', label: 'Blue Line', color: '#003DA5' },
  { key: 'mattapan', label: 'Mattapan Trolley', color: '#DA291C' },
];

/** Maps location `type` to marker colour. Green is free, blue is paid, and
 * grey is cost to confirm. `mixed` is a CSS gradient of half green and
 * half blue, so each value is a CSS `background` value. The `default`
 * key colours any other type. */
export const MARKER_COLORS: Record<string, string> = {
  community: '#059669',
  professional: '#3B82F6',
  mixed: 'linear-gradient(135deg, #059669 50%, #3B82F6 50%)',
  unknown: '#64748B',
  bcyf: '#7C3AED',
  default: '#64748B',
};

/** Maps location `type` to legend words. The words are cost words, because
 * the type derives from cost. */
export const MARKER_LABELS: Record<string, string> = {
  community: 'Free',
  professional: 'Paid',
  mixed: 'Free and paid',
  unknown: 'Cost to confirm',
  bcyf: 'BCYF Center',
};

/** Maps stored activity values to plain-words names, for spoken
 * announcements. A stored value such as `repair_paid` would be read
 * as written by a screen reader. */
export const ACTIVITY_LABELS: Record<string, string> = {
  donation_drop: 'donation drop-off',
  donation_pick: 'donation pick-up',
  repair_paid: 'paid repair',
  resale_buy: 'buy second-hand',
  renting: 'renting',
};

/** Maps marker type to cost words, for announcements. `mixed` states both
 * costs. The `unknown` type has no entry, so it adds no cost word. */
const MARKER_TYPE_WORDS: Record<string, string> = {
  community: 'free',
  professional: 'paid',
  mixed: 'some free, some paid',
  bcyf: 'BCYF center',
};

/** Maps results cost group (`free`, `paid`, `unknown`) to cost words, for
 * marker announcements. */
export const COST_GROUP_WORDS: Record<string, string> = {
  free: 'free',
  paid: 'paid',
  unknown: 'cost to confirm',
};

/**
 * Returns the service text of one provider for a marker announcement.
 *
 * @param activities - Stored activity values. The array stays unchanged.
 * @param type - A location type. The cost word comes from the type.
 * @returns The activity words joined with `, `, then the cost word of
 *   `type` when one exists.
 * @remarks
 * An activity word is its `ACTIVITY_LABELS` entry, or the stored value
 * with each `_` replaced by a space. The cost word is skipped when any
 * activity word already contains it as a substring, so `paid repair`
 * with type `professional` gains no `paid`. An empty list with a
 * `community` type gives only the cost word.
 *
 * @example
 * serviceText(['donation_drop', 'repair_paid'], 'community'); // 'donation drop-off, paid repair, free'
 * serviceText(['repair_paid'], 'professional'); // 'paid repair'
 * serviceText(['renting'], 'mixed'); // 'renting, some free, some paid'
 * serviceText(['foo_bar'], 'unknown'); // 'foo bar'
 * serviceText([], 'community'); // 'free'
 */
export function serviceText(activities: string[], type: string): string {
  const parts = activities.map((activity) => ACTIVITY_LABELS[activity] ?? activity.replace(/_/g, ' '));
  const costWord = MARKER_TYPE_WORDS[type];
  if (costWord && !parts.some((part) => part.includes(costWord))) parts.push(costWord);
  return parts.join(', ');
}
