/**
 * Turns API locations into the option cards of the results, options, and search pages.
 *
 * A `Location` holds services. The adapter keeps the services that match the journey goal or the
 * search service type. It groups their cost and writes each display line of a `RepairOption`. A
 * missing distance, hours, source, or verification date gets a fallback sentence. Two locations with
 * the same provider identity merge into one option.
 *
 * The module also holds the helpers that describe reuse and recycling coverage: the acceptance note,
 * the per-activity counts, and the per-category rows.
 */

import type { LocationId } from '../lib/types';
import type { Location, Service } from '../lib/types';
import { costKindForServices } from '../lib/types';
import { itemCategory, type DecisionGoal, type JourneyState, type RepairItem } from './journeyState';
import { REUSE_ACTIVITIES, SERVICE_TYPE_ACTIVITIES } from './resultRequestPlan';
import type { ItemCategory, ServiceType } from './searchParams';


/**
 * Names the cost of an option. `unknown` covers a set with free and paid services together. It also
 * covers a set with a service that has no cost from `cost_tier` or from its activity name.
 */
export type CostGroup = 'free' | 'paid' | 'unknown';


/**
 * Describes one provider option as the results, options, and search pages display it.
 */
export interface RepairOption {
  /** `location-` and the location id. */
  id: string;
  /** Identifies the location the option came from. */
  locationId: LocationId;
  name: string;
  /** Labels the kind. The goal or the service type picks it, and the cost group splits `repair`. */
  optionType:
    | 'Community provider'
    | 'Repair provider'
    | 'Reuse provider'
    | 'Donation provider'
    | 'Circular option'
    | 'Recycling option';
  costGroup: CostGroup;
  address: string;
  /** Gives miles with one decimal and the unit, such as `1.0 mile away`, or a fallback sentence. */
  distance: string;
  /** Gives the hours text of the location, or a fallback sentence. */
  timing: string;
  /** Lists the activity of each matching service, in service order. */
  activities: string[];
  /** Lists the distinct item categories of the matching services. The coverage lists count from these. */
  categories: string[];
  /**
   * Holds the acceptance note of the card: one part for each item category the visitor chose. The note
   * comes from `services.item_category` of the matching services, and `acceptanceNoteForCategories`
   * writes it.
   */
  acceptedItems: string;
  phone?: string;
  /** Links the website when its protocol is `http:` or `https:`, as the normalized `href`. */
  website?: string;
  /** Labels the source, such as `OpenStreetMap preview listing`. */
  source: string;
  /** Gives the verification date text of the location, or a fallback sentence. */
  lastVerified: string;
  coordinates: { lat: number; lng: number };
}


/** Tests whether the service belongs to the goal. An absent or unknown goal reads as `repair`. */
function serviceMatchesGoal(service: Service, goal?: DecisionGoal): boolean {
  switch (goal) {
    case 'reuse':
      // The eight activities of `REUSE_ACTIVITIES`.
      return REUSE_ACTIVITIES.some((entry) => entry.activity === service.activity);
    case 'circular':
      return (
        service.activity.startsWith('donation_') ||
        service.activity.startsWith('resale_') ||
        service.activity === 'lending' ||
        service.activity === 'renting'
      );
    case 'recycle':
      return service.activity === 'recycle';
    default:
      return service.activity.startsWith('repair_');
  }
}


/**
 * Keeps the services of the goal, then keeps the services of the chosen item categories. An item
 * without a category, such as `Other item`, adds no category. With no chosen category, the goal
 * services stay whole.
 */
function relevantServices(services: Service[], journey: JourneyState): Service[] {
  // Step 1: the categories of the chosen items.
  const selectedCategories = journey.items
    .map((item) => itemCategory(item.type))
    .filter((category): category is string => Boolean(category));


  // Step 2: the goal filter, then the category filter when step 1 found a category.
  const goalServices = services.filter((service) => serviceMatchesGoal(service, journey.goal));
  if (selectedCategories.length === 0) return goalServices;
  return goalServices.filter((service) => selectedCategories.includes(service.item_category));
}


/**
 * Maps the cost kind of the services to a cost group. `costKindForServices` reads `cost_tier`, and
 * `tierForActivity` supplies a tier from the activity name. The kind `mixed` becomes `unknown`,
 * because the cost depends on which service the visitor takes.
 */
function costGroupFor(services: Service[]): CostGroup {
  const kind = costKindForServices(services);
  if (kind === 'free') return 'free';
  if (kind === 'paid') return 'paid';
  return 'unknown';
}


/** Picks the kind label for a journey goal. A repair goal gives `Community provider` for free and
 * `Repair provider` otherwise. */
function optionTypeFor(goal?: DecisionGoal, costGroup?: CostGroup): RepairOption['optionType'] {
  if (goal === 'reuse') return 'Reuse provider';
  if (goal === 'circular') return 'Circular option';
  if (goal === 'recycle') return 'Recycling option';
  return costGroup === 'free' ? 'Community provider' : 'Repair provider';
}


/** Builds the source label: a fallback for no source, two named sources, and the source name with
 * spaces for underscores. */
function sourceLabel(source?: string): string {
  if (!source) return 'Source not provided';
  if (source === 'openstreetmap') return 'OpenStreetMap preview listing';
  if (source === 'bcyf') return 'Boston Centers for Youth & Families preview listing';
  return `${source.replace(/_/g, ' ')} preview listing`;
}


/** Returns the normalized `href` of an `http:` or `https:` website, or `undefined` for any other value. */
function safeWebsiteUrl(website?: string): string | undefined {
  if (!website) return undefined;
  try {
    const parsed = new URL(website);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}


/** Trims, lower-cases, and collapses runs of whitespace, so spelling variants of one name compare equal. */
function normalizeIdentityValue(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}


/** Builds the identity of a provider: normalized name, normalized address, option type, and cost group. */
function canonicalProviderKey(option: RepairOption): string {
  return [
    normalizeIdentityValue(option.name),
    normalizeIdentityValue(option.address),
    option.optionType,
    option.costGroup,
  ].join('|');
}


/**
 * @param items - The journey items. The array stays unchanged.
 * @returns A new array of category names in item order, each once. `Television` and `Computer or
 *   phone` both map to `electronics`, so they give one entry. An item with no category, such as
 *   `Other item`, adds nothing.
 *
 * @example
 * chosenCategories([
 *   { id: 'a', type: 'Television', brand: '', model: '' },
 *   { id: 'b', type: 'Computer or phone', brand: '', model: '' },
 *   { id: 'c', type: 'Other item', brand: '', model: '' },
 *   { id: 'd', type: 'Shoes', brand: '', model: '' },
 * ]);
 * // ['electronics', 'shoes']
 */
export function chosenCategories(items: RepairItem[]): string[] {
  const chosen: string[] = [];
  for (const item of items) {
    const category = itemCategory(item.type);
    if (category && !chosen.includes(category)) chosen.push(category);
  }
  return chosen;
}

/**
 * Writes the acceptance note of one provider.
 *
 * @param chosen - The category names the visitor chose, in order.
 * @param providerCategories - The categories of the provider matching services.
 * @returns With an empty `chosen`, one sentence that acceptance is not confirmed and the visitor
 *   should call first. Otherwise one part for each chosen category, joined by `; `. A category in
 *   `providerCategories` gives `Takes` and the category words with a lower-case first letter. Any
 *   other category gives the category words, then `: not confirmed — call first`. The words come
 *   from `RECYCLE_CATEGORY_WORDS`, and the category name itself stands in for an unlisted category.
 * @remarks The note reads the categories of the services. A category without a service reads as not
 *   confirmed.
 *
 * @example
 * acceptanceNoteForCategories(['clothing', 'electronics'], ['electronics']);
 * // 'Clothing or textiles: not confirmed — call first; Takes electronics'
 * acceptanceNoteForCategories(['books'], ['books']); // 'Takes books'
 * acceptanceNoteForCategories(['books'], []); // 'books: not confirmed — call first'
 */
export function acceptanceNoteForCategories(
  chosen: string[],
  providerCategories: string[],
): string {
  if (chosen.length === 0) {
    return 'Acceptance is not confirmed — call first: the preview data does not say whether this place takes your item.';
  }
  return chosen
    .map((category) => {
      const words = RECYCLE_CATEGORY_WORDS[category] ?? category;
      return providerCategories.includes(category)
        ? `Takes ${words.charAt(0).toLowerCase() + words.slice(1)}`
        : `${words}: not confirmed — call first`;
    })
    .join('; ');
}

/**
 * Builds the sorted option list for the results page from locations and the journey.
 *
 * @param locations - The API locations. The array and its objects stay unchanged.
 * @param journey - The journey that holds the goal, the items, the priority, and the willing distance.
 * @returns A new array of `RepairOption`, one for each provider identity. A location with no
 *   matching service gives no option.
 * @remarks
 * The function runs these steps:
 *
 * 1. For each location, keep the services of the goal and of the chosen item categories, as
 *    `relevantServices` does. A location with none is skipped.
 * 2. Build one option from the kept services. Each field follows its rule in `RepairOption`, from
 *    the cost group to the verification date.
 * 3. Merge options with the same provider identity. The later option replaces the data of the
 *    earlier one and keeps its place in the list.
 * 4. Sort. With the priority `time`, options whose timing holds `not provided` come last. Then free
 *    before paid before unknown. Then options within the willing distance before the others. Then
 *    nearer first, with a missing distance last. Then by name.
 *
 * The distance comes from `distanceMiles` of the location. The willing distance only orders the list.
 *
 * @example
 * // One location with a `repair_paid` service for electronics, a distance of 1 mile, and the goal `repair`.
 * adaptRepairOptions(locations, journey)[0].distance; // '1.0 mile away'
 * // Locations 1 and 2 share a name and an address once case and spaces are normalized.
 * adaptRepairOptions([location1, location2, location3], journey).map((option) => option.id);
 * // ['location-2', 'location-3']
 */
export function adaptRepairOptions(locations: Location[], journey: JourneyState): RepairOption[] {
  // Steps 1 and 2: one option for each location that has a matching service.
  const options = locations.flatMap((location) => {
    const services = relevantServices(location.services ?? [], journey);
    if (services.length === 0) return [];


    const categories = [...new Set(services.map((service) => service.item_category))];
    const costGroup = costGroupFor(services);
    return [
      {
        id: `location-${location.id}`,
        locationId: location.id,
        name: location.name,
        optionType: optionTypeFor(journey.goal, costGroup),
        costGroup,
        address: location.address,
        // The unit is `mile` only for a distance of exactly 1, so 1.04 reads `1.0 miles away`.
        distance:
          location.distanceMiles !== undefined
            ? `${location.distanceMiles.toFixed(1)} ${location.distanceMiles === 1 ? 'mile' : 'miles'} away`
            : 'Distance not available in preview data',
        timing: location.hours || 'Hours not provided — contact before visiting',
        acceptedItems: acceptanceNoteForCategories(
          chosenCategories(journey.items),
          categories,
        ),
        activities: services.map((service) => service.activity),
        categories,
        phone: location.phone,
        website: safeWebsiteUrl(location.website),
        source: sourceLabel(location.source),
        lastVerified: location.last_verified || 'Verification date not available',
        coordinates: { lat: location.lat, lng: location.lng },
      } satisfies RepairOption,
    ];
  });


  // Step 3: a Map keeps the first position of a key and the last value set for it.
  const uniqueOptions = [...new Map(
    options.map((option) => [canonicalProviderKey(option), option]),
  ).values()];

  // Step 4: the sort keys. Each key breaks the ties of the key before it.
  const groupOrder: Record<CostGroup, number> = { free: 0, paid: 1, unknown: 2 };
  const distanceByLocationId = new Map(
    locations.map((location) => [location.id, location.distanceMiles]),
  );
  const distanceOf = (option: RepairOption): number =>
    distanceByLocationId.get(option.locationId) ?? Number.POSITIVE_INFINITY;
  const withinLimit = (option: RepairOption): number => {
    if (journey.willingDistance === undefined) return 0;
    const distance = distanceByLocationId.get(option.locationId);
    return distance !== undefined && distance <= journey.willingDistance ? 0 : 1;
  };

  return uniqueOptions.sort((a, b) => {
    if (journey.priority === 'time') {
      const timingDifference =
        Number(a.timing.includes('not provided')) - Number(b.timing.includes('not provided'));
      if (timingDifference !== 0) return timingDifference;
    }
    return (
      groupOrder[a.costGroup] - groupOrder[b.costGroup] ||
      withinLimit(a) - withinLimit(b) ||
      distanceOf(a) - distanceOf(b) ||
      a.name.localeCompare(b.name)
    );
  });
}

function optionTypeForServiceType(
  serviceType: ServiceType,
  costGroup?: CostGroup,
): RepairOption['optionType'] {
  if (serviceType === 'reuse') return 'Reuse provider';
  if (serviceType === 'donate') return 'Donation provider';
  return costGroup === 'free' ? 'Community provider' : 'Repair provider';
}

/**
 * Builds the sorted option list for the `/search` route from locations, a service type, and a category.
 *
 * @param locations - The API locations. The array and its objects stay unchanged.
 * @param serviceType - `repair`, `reuse`, or `donate`. It picks the activities and the option type.
 * @param category - Optional. Absent means every category.
 * @returns A new array of `RepairOption`, one for each provider identity.
 * @remarks
 * The function runs these steps:
 *
 * 1. For each location, keep the services whose activity is in `SERVICE_TYPE_ACTIVITIES[serviceType]`
 *    and, with a category, whose `item_category` equals the category. A location with none is skipped.
 * 2. Build one option from the kept services. The option type is `Reuse provider` for `reuse`,
 *    `Donation provider` for `donate`, and the repair labels for `repair`. The acceptance note covers
 *    the category alone, and without a category it says acceptance is not confirmed.
 * 3. Merge options with the same provider identity, as `adaptRepairOptions` does.
 * 4. Sort by cost group, then distance, then name.
 *
 * @example
 * // One location with `repair_free` and `donation_pick` services for tools.
 * adaptSearchOptions(locations, 'donate', 'tools')
 *   .map((o) => [o.activities, o.optionType, o.costGroup, o.acceptedItems]);
 * // [[['donation_pick'], 'Donation provider', 'free', 'Takes tools']]
 */
export function adaptSearchOptions(
  locations: Location[],
  serviceType: ServiceType,
  category?: ItemCategory,
): RepairOption[] {
  const activities = SERVICE_TYPE_ACTIVITIES[serviceType];
  // Steps 1 and 2: one option for each location with a service of the service type and category.
  const options = locations.flatMap((location) => {
    const services = (location.services ?? []).filter(
      (service) =>
        activities.includes(service.activity) &&
        (category === undefined || service.item_category === category),
    );
    if (services.length === 0) return [];

    const categories = [...new Set(services.map((service) => service.item_category))];
    const costGroup = costGroupFor(services);
    return [
      {
        id: `location-${location.id}`,
        locationId: location.id,
        name: location.name,
        optionType: optionTypeForServiceType(serviceType, costGroup),
        costGroup,
        address: location.address,
        distance:
          location.distanceMiles !== undefined
            ? `${location.distanceMiles.toFixed(1)} ${location.distanceMiles === 1 ? 'mile' : 'miles'} away`
            : 'Distance not available in preview data',
        timing: location.hours || 'Hours not provided — contact before visiting',
        // With a category, a service lists it, so the note confirms the category. Without one, the note
        // is the not-confirmed sentence.
        acceptedItems: acceptanceNoteForCategories(
          category === undefined ? [] : [category],
          categories,
        ),
        activities: services.map((service) => service.activity),
        categories,
        phone: location.phone,
        website: safeWebsiteUrl(location.website),
        source: sourceLabel(location.source),
        lastVerified: location.last_verified || 'Verification date not available',
        coordinates: { lat: location.lat, lng: location.lng },
      } satisfies RepairOption,
    ];
  });

  // Step 3: merge by provider identity, as in `adaptRepairOptions`.
  const uniqueOptions = [
    ...new Map(options.map((option) => [canonicalProviderKey(option), option])).values(),
  ];

  // Step 4: sort by cost group (free, paid, unknown), then nearer first with a missing distance
  // last, then by name.
  const groupOrder: Record<CostGroup, number> = { free: 0, paid: 1, unknown: 2 };
  const distanceByLocationId = new Map(
    locations.map((location) => [location.id, location.distanceMiles]),
  );
  const distanceOf = (option: RepairOption): number =>
    distanceByLocationId.get(option.locationId) ?? Number.POSITIVE_INFINITY;
  return uniqueOptions.sort(
    (a, b) =>
      groupOrder[a.costGroup] - groupOrder[b.costGroup] ||
      distanceOf(a) - distanceOf(b) ||
      a.name.localeCompare(b.name),
  );
}


/**
 * Lists the four fact lines of an option card.
 *
 * @returns A new array of four strings in this order: the cost line, the distance, the timing, and the
 *   acceptance note. The cost line maps `free` to `Listed as free`, `paid` to
 *   `Paid service; price not provided`, and `unknown` to `Cost not provided`.
 *
 * @example
 * // An option with costGroup 'free', distance '1.0 mile away', timing '9-5', acceptedItems 'Takes tools'.
 * optionFacts(option); // ['Listed as free', '1.0 mile away', '9-5', 'Takes tools']
 * optionFacts({ ...option, costGroup: 'unknown' })[0]; // 'Cost not provided'
 */
export function optionFacts(option: RepairOption): string[] {
  const cost =
    option.costGroup === 'free'
      ? 'Listed as free'
      : option.costGroup === 'paid'
        ? 'Paid service; price not provided'
        : 'Cost not provided';
  return [cost, option.distance, option.timing, option.acceptedItems];
}

/**
 * Writes one sentence about what a place does, from its reuse activities.
 *
 * @param activities - The activity names of an option. The array stays unchanged.
 * @returns One sentence of the `placeWords` of each reuse activity found. The phrases follow the
 *   order of `REUSE_ACTIVITIES` and appear once each. They join with `; `, and the first letter is
 *   a capital. `undefined` when no activity is a reuse activity. An unknown activity adds nothing.
 *
 * @example
 * reuseActivitySentence(['resale_buy', 'mystery', 'donation_pick']);
 * // 'Picks up donations; sells used items'
 * reuseActivitySentence(['repair_free']); // undefined
 */
export function reuseActivitySentence(activities: string[]): string | undefined {
  const words = REUSE_ACTIVITIES.filter((entry) => activities.includes(entry.activity)).map(
    (entry) => entry.placeWords,
  );
  const unique = [...new Set(words)];
  if (unique.length === 0) return undefined;
  // The phrases start in lower case, so the first letter takes a capital to open the sentence.
  const sentence = unique.join('; ');
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

/**
 * Counts the options that offer each reuse activity.
 *
 * @param options - The options shown. The array stays unchanged.
 * @returns A new `Map` with one key for each activity of `REUSE_ACTIVITIES`, in that order. A value
 *   is the number of options with that activity, and an option counts once for an activity it holds
 *   twice. A reuse activity held by no option maps to 0. An activity outside the reuse set has no key.
 *
 * @example
 * // One option with the activities donation_drop, donation_drop, refill, and repair_free.
 * [...countOptionsByActivity([option]).entries()];
 * // [['donation_drop', 1], ['donation_pick', 0], ['resale_buy', 0], ['resale_sell', 0],
 * //  ['borrowing', 0], ['renting', 0], ['lending', 0], ['refill', 1]]
 */
export function countOptionsByActivity(options: RepairOption[]): Map<string, number> {
  const counts = new Map<string, number>(
    REUSE_ACTIVITIES.map((entry) => [entry.activity, 0]),
  );
  for (const option of options) {
    for (const activity of new Set(option.activities)) {
      if (counts.has(activity)) counts.set(activity, (counts.get(activity) ?? 0) + 1);
    }
  }
  return counts;
}

/**
 * Counts the recycling options per item category for {@link recycleCoverageRows}.
 *
 * @param options - The options shown. The array stays unchanged.
 * @returns A new `Map` from a category to the number of options that hold the `recycle` activity and
 *   list the category. A category listed twice in one option counts once. A category that no
 *   recycling option lists has no key.
 *
 * @example
 * // Option 1: activities ['recycle'], categories ['clothing', 'clothing', 'tools'].
 * // Option 2: activities ['donation_drop'], categories ['clothing'].
 * [...countRecycleOptionsByCategory([option1, option2]).entries()];
 * // [['clothing', 1], ['tools', 1]]
 */
export function countRecycleOptionsByCategory(options: RepairOption[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const option of options) {
    if (!option.activities.includes('recycle')) continue;
    for (const category of new Set(option.categories)) {
      counts.set(category, (counts.get(category) ?? 0) + 1);
    }
  }
  return counts;
}

/**
 * Names a service category on a card and in a coverage row. `books` and `furniture`
 * have no entry, and the category name stands in for them.
 */
export const RECYCLE_CATEGORY_WORDS: Record<string, string> = {
  clothing: 'Clothing or textiles',
  electronics: 'Electronics',
  shoes: 'Shoes',
  tools: 'Tools',
};

/** Describes one row of the recycling coverage list. */
export interface RecycleCoverageRow {
  /** Labels the row with the category words, or the item type for an item without a category. */
  label: string;
  /** Counts the recycling options that match the row. */
  count: number;
}

/**
 * Builds the recycling coverage rows for the chosen items.
 *
 * @param items - The journey items. The array stays unchanged.
 * @param options - The options shown.
 * @returns A new array with one row for each distinct category and one row for each distinct item
 *   type without a category, in item order. A category row holds the words of the category and the
 *   count from `countRecycleOptionsByCategory`, or 0. An item without a category holds its trimmed
 *   type, or `Your item` when the type is blank, and the count of every recycling option. An empty
 *   `items` gives `[]`.
 * @remarks A row stays in the list when its count is 0.
 *
 * @example
 * // The option list is empty, so every count is 0.
 * recycleCoverageRows([Television, Computer or phone, Clothing or textiles, Other item, '  ', Other item], []);
 * // [{ label: 'Electronics', count: 0 }, { label: 'Clothing or textiles', count: 0 },
 * //  { label: 'Other item', count: 0 }, { label: 'Your item', count: 0 }]
 */
export function recycleCoverageRows(
  items: RepairItem[],
  options: RepairOption[],
): RecycleCoverageRow[] {
  // Step 1: the per-category counts and the all-recycling count.
  const counts = countRecycleOptionsByCategory(options);
  const totalRecycle = options.filter((option) => option.activities.includes('recycle')).length;
  const rows: RecycleCoverageRow[] = [];
  const seen = new Set<string>();
  // Step 2: one row for each distinct category or uncategorised type. `seen` skips a repeat.
  for (const item of items) {
    const category = itemCategory(item.type);
    if (category) {
      if (seen.has(category)) continue;
      seen.add(category);
      rows.push({
        label: RECYCLE_CATEGORY_WORDS[category] ?? category,
        count: counts.get(category) ?? 0,
      });
    } else {
      const label = item.type.trim() || 'Your item';
      if (seen.has(`item:${label}`)) continue;
      seen.add(`item:${label}`);
      rows.push({ label, count: totalRecycle });
    }
  }
  return rows;
}

