/**
 * @fileoverview types.ts
 *
 * Think of this file as the shared dictionary for places. The server has its way of describing
 * a place, and the screens have theirs. Both are written down here, along with the translator
 * that turns one into the other and the words and colors we use for cost.
 */

/** The name tag of a place. It never changes, so a saved link keeps working. */
export type LocationId = string;

/**
 * Checks that a value from a web address could be a place's name tag, before anyone goes
 * looking for it.
 */
export function isLocationId(value: unknown): value is LocationId {
  return typeof value === 'string' && /^[\w-]+$/.test(value);
}

/**
 * A place as the server sends it.
 *
 * Several sources can describe the same place, and the data job merges them into this one
 * record. Only the name tag, the name, and the spot on the map are certain. Everything else may
 * be missing.
 *
 * - `opening_hours`: written in OpenStreetMap's own shorthand, such as `Mo-Fr 09:00-17:00`.
 * - `last_verified`: the day someone last checked the details.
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

/** Another name for `MergedLocation`, kept because older code uses it. */
export type LocationRaw = MergedLocation;

/** One thing a place does for one kind of item, such as "paid repair of clothing". */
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

/**
 * What a place costs when you look at everything it does: all free, all paid, some of each, or
 * not known.
 */
export type CostKind = 'free' | 'paid' | 'mixed' | 'unknown';

/**
 * Guesses the cost from the kind of service, for places that never told us.
 *
 * Gifts are free and shops charge. Anything less certain gets no guess, and the visitor reads
 * "cost to confirm" instead of a promise we cannot keep.
 */
export function tierForActivity(activity: string): 'free' | 'paid' | undefined {
  if (activity === 'repair_free' || activity.startsWith('donation_')) return 'free';
  if (activity === 'repair_paid' || activity === 'resale_buy' || activity === 'renting')
    return 'paid';
  return undefined;
}

/**
 * Sums up the cost of a whole place in one word.
 *
 * One service with no known cost makes the whole answer "unknown". Calling a place free because
 * most of it is free could send someone there without the money they need.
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
 * Writes the line that says when a place was last checked, such as "Last checked: March 3,
 * 2026".
 *
 * It says "not recorded" when nobody knows, because a visitor deserves to know that too.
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

/**
 * A place as the screens use it, with everything worked out and ready to show.
 *
 * - `address`: the parts of the address joined into one line.
 * - `material_categories`: the kinds of items it accepts.
 * - `rating`, `review_count`, `helped_count`: numbers about how people like it, when a source
 *   gives them.
 * - `co2_saved`, `credits`: estimates used by older screens.
 */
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
 * The translator: takes a place from the server and gives back one that the screens can show.
 *
 * It fills small gaps on the way, such as "Address not available", and looks up the nearest
 * MBTA station.
 */
export function normalizeLocation(raw: MergedLocation): Location {
  // Put the parts of the address together, and skip the ones we do not have.
  const addressParts = [raw.street, raw.city, raw.state, raw.postcode].filter(Boolean);
  // List everything the place does, each thing once.
  const activities = raw.services ? [...new Set(raw.services.map((s) => s.activity))] : [];
  // Name a cost only when every service agrees. Otherwise one cheap service would speak for all
  // of them.
  const kind = costKindForServices(raw.services);
  const costTier = kind === 'free' || kind === 'paid' ? kind : undefined;

  // Now everything is known, so put it together.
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

/**
 * Decides which group a place belongs to, which sets the color of its marker.
 *
 * City youth centers (BCYF) get their own group because families look for them by name. Every
 * other place is grouped by cost.
 */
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

/**
 * One thing a visitor did and wrote down, such as repairing a toaster.
 *
 * - `savings`: money saved, in dollars.
 * - `credits`: the credits it earned.
 */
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

/**
 * A visitor's activities added up: how many, how much CO2 (in kilograms), how much money, how
 * many credits.
 */
export interface ImpactStats {
  items_diverted: number;
  co2_prevented: number;
  money_saved: number;
  credits_earned: number;
}

/** One choice in the subway line filter: its short name, its full name, and its color. */
export interface MBTALine {
  key: string;
  label: string;
  color: string;
}

/** The choices in the subway line filter, in the colors that riders know from the map. */
export const MBTA_LINES: MBTALine[] = [
  { key: 'all', label: 'All MBTA Lines', color: '#64748B' },
  { key: 'orange', label: 'Orange Line', color: '#ED8B00' },
  { key: 'red', label: 'Red Line', color: '#DA291C' },
  { key: 'green', label: 'Green Line', color: '#00843D' },
  { key: 'blue', label: 'Blue Line', color: '#003DA5' },
  { key: 'mattapan', label: 'Mattapan Trolley', color: '#DA291C' },
];

/**
 * The color of each group of places on the map. Green is free, blue is paid, and gray means the
 * cost still has to be confirmed. A place that is some of each is half green, half blue.
 */
export const MARKER_COLORS: Record<string, string> = {
  community: '#059669',
  professional: '#3B82F6',
  mixed: 'linear-gradient(135deg, #059669 50%, #3B82F6 50%)',
  unknown: '#64748B',
  bcyf: '#7C3AED',
  default: '#64748B',
};

/** The words beside each color in the map's legend. */
export const MARKER_LABELS: Record<string, string> = {
  community: 'Free',
  professional: 'Paid',
  mixed: 'Free and paid',
  unknown: 'Cost to confirm',
  bcyf: 'BCYF Center',
};

/**
 * Everyday words for each service. A screen reader would otherwise read `repair_paid` out loud
 * exactly like that.
 */
export const ACTIVITY_LABELS: Record<string, string> = {
  donation_drop: 'donation drop-off',
  donation_pick: 'donation pick-up',
  repair_paid: 'paid repair',
  resale_buy: 'buy second-hand',
  renting: 'renting',
};

/**
 * The cost of a place in words, for people who hear the map instead of seeing its colors. A
 * place with an unknown cost says nothing extra.
 */
const MARKER_TYPE_WORDS: Record<string, string> = {
  community: 'free',
  professional: 'paid',
  mixed: 'some free, some paid',
  bcyf: 'BCYF center',
};

/** The same idea for the groups on the results page. */
export const COST_GROUP_WORDS: Record<string, string> = {
  free: 'free',
  paid: 'paid',
  unknown: 'cost to confirm',
};

/**
 * Builds the short description that a screen reader says for a place, such as "paid repair,
 * donation drop-off, some free, some paid".
 *
 * It leaves out the cost when the services already said it, so nobody hears "free" twice.
 */
export function serviceText(activities: string[], type: string): string {
  const parts = activities.map((activity) => ACTIVITY_LABELS[activity] ?? activity.replace(/_/g, ' '));
  const costWord = MARKER_TYPE_WORDS[type];
  if (costWord && !parts.some((part) => part.includes(costWord))) parts.push(costWord);
  return parts.join(', ');
}
