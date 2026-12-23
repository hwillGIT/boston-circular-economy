/**
 * @fileoverview optionAdapter.ts
 *
 * Think of this file as the person who writes the cards in a shop window. The server knows a
 * lot about each place, and a visitor wants four answers: what does it cost, how far is it,
 * when is it open, and will it take my item?
 *
 * When we do not know something, the card says so. "Call first" is better than sending someone
 * across the city for nothing.
 */

import type { LocationId } from '../lib/types';
import type { Location, Service } from '../lib/types';
import { costKindForServices } from '../lib/types';
import { itemCategory, type DecisionGoal, type JourneyState, type RepairItem } from './journeyState';
import { REUSE_ACTIVITIES, SERVICE_TYPE_ACTIVITIES } from './resultRequestPlan';
import type { ItemCategory, ServiceType } from './searchParams';


/**
 * What a card says about the price. `unknown` also covers places that are partly free and
 * partly paid, because the price depends on what you need.
 */
export type CostGroup = 'free' | 'paid' | 'unknown';


/** One card. */
export interface RepairOption {
  /** The card's own name on the page. */
  id: string;
  /** The place it is about. */
  locationId: LocationId;
  name: string;
  /** The line above the name, such as "Community provider" for a free repair. */
  optionType:
    | 'Community provider'
    | 'Repair provider'
    | 'Reuse provider'
    | 'Donation provider'
    | 'Circular option'
    | 'Recycling option';
  costGroup: CostGroup;
  address: string;
  /** How far away it is, such as "1.0 mile away", or a sentence that says we do not know. */
  distance: string;
  /** When it is open, or a reminder to ask first. */
  timing: string;
  /** Everything the place does that fits the visitor's question. */
  activities: string[];
  /** The groups of items it does that for. */
  categories: string[];
  /** Whether it takes what the visitor has, one item at a time. */
  acceptedItems: string;
  phone?: string;
  /** Its website. Only ordinary web addresses are let through. */
  website?: string;
  /** Where we got the listing from. */
  source: string;
  /** When someone last checked it. */
  lastVerified: string;
  coordinates: { lat: number; lng: number };
}


/** Says whether one service is any help with the visitor's goal. */
function serviceMatchesGoal(service: Service, goal?: DecisionGoal): boolean {
  switch (goal) {
    case 'reuse':
      // Any of the eight ways to reuse something will do.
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
 * Picks the services worth mentioning: the ones that fit the goal, for the kinds of items the
 * visitor has.
 *
 * An item in no group, such as "Other item", removes nothing. We would rather show a few places
 * too many than hide the right one.
 */
function relevantServices(services: Service[], journey: JourneyState): Service[] {
  // Which groups do the visitor's items belong to?
  const selectedCategories = journey.items
    .map((item) => itemCategory(item.type))
    .filter((category): category is string => Boolean(category));


  // Keep the services that fit the goal, and then the ones for those groups.
  const goalServices = services.filter((service) => serviceMatchesGoal(service, journey.goal));
  if (selectedCategories.length === 0) return goalServices;
  return goalServices.filter((service) => selectedCategories.includes(service.item_category));
}


/** Sums up what those services cost in one word. */
function costGroupFor(services: Service[]): CostGroup {
  const kind = costKindForServices(services);
  if (kind === 'free') return 'free';
  if (kind === 'paid') return 'paid';
  return 'unknown';
}


/** Picks the line above the name for someone who answered the guided questions. */
function optionTypeFor(goal?: DecisionGoal, costGroup?: CostGroup): RepairOption['optionType'] {
  if (goal === 'reuse') return 'Reuse provider';
  if (goal === 'circular') return 'Circular option';
  if (goal === 'recycle') return 'Recycling option';
  return costGroup === 'free' ? 'Community provider' : 'Repair provider';
}


/** Says where a listing came from in words a visitor understands. */
function sourceLabel(source?: string): string {
  if (!source) return 'Source not provided';
  if (source === 'openstreetmap') return 'OpenStreetMap preview listing';
  if (source === 'bcyf') return 'Boston Centers for Youth & Families preview listing';
  return `${source.replace(/_/g, ' ')} preview listing`;
}


/**
 * Lets a website through only when it is an ordinary web address.
 *
 * Listings come from open data that anyone can edit. A link that starts with `javascript:`
 * could run someone else's code on our page.
 */
function safeWebsiteUrl(website?: string): string | undefined {
  if (!website) return undefined;
  try {
    const parsed = new URL(website);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}


/**
 * Smooths out capital letters and extra spaces, so "Joe's Shoes" and "joe's shoes" count as the
 * same name.
 */
function normalizeIdentityValue(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}


/**
 * Builds the fingerprint of a place. Two listings with the same fingerprint are the same place,
 * and get one card.
 */
function canonicalProviderKey(option: RepairOption): string {
  return [
    normalizeIdentityValue(option.name),
    normalizeIdentityValue(option.address),
    option.optionType,
    option.costGroup,
  ].join('|');
}


/** Lists the groups the visitor's items belong to, each once. */
export function chosenCategories(items: RepairItem[]): string[] {
  const chosen: string[] = [];
  for (const item of items) {
    const category = itemCategory(item.type);
    if (category && !chosen.includes(category)) chosen.push(category);
  }
  return chosen;
}

/**
 * Writes whether a place takes the visitor's items, such as "Takes shoes; Tools: not confirmed
 * — call first".
 *
 * It never says "no". Our data can only show what a place told us, and not what it forgot to
 * mention.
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
 * Writes and sorts all the cards for someone who answered the guided questions.
 *
 * 1. Keep the places that can help.
 * 2. Write a card for each.
 * 3. Put double listings together.
 * 4. Sort them: free ones first, then the ones within reach, then the closest. Someone in a
 *    hurry sees places with known hours before all others.
 */
export function adaptRepairOptions(locations: Location[], journey: JourneyState): RepairOption[] {
  // A place without a fitting service gets no card.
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
        // Only exactly 1 is a "mile". Anything else is "miles", even 1.04.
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


  // Two listings of the same place become one. The later one in the list wins.
  const uniqueOptions = [...new Map(
    options.map((option) => [canonicalProviderKey(option), option]),
  ).values()];

  // A smaller number comes first. The next rule only counts when the one before it ends in a
  // tie.
  const groupOrder: Record<CostGroup, number> = { free: 0, paid: 1, unknown: 2 };
  const distanceByLocationId = new Map(
    locations.map((location) => [location.id, location.distanceMiles]),
  );
  /** How far away a card's place is. When we do not know, it goes to the end of the line. */
  const distanceOf = (option: RepairOption): number =>
    distanceByLocationId.get(option.locationId) ?? Number.POSITIVE_INFINITY;
  /**
   * Whether it is within the distance the visitor is willing to go. Places farther away come
   * later and are never hidden.
   */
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

/** Picks the line above the name for someone who used the search page. */
function optionTypeForServiceType(
  serviceType: ServiceType,
  costGroup?: CostGroup,
): RepairOption['optionType'] {
  if (serviceType === 'reuse') return 'Reuse provider';
  if (serviceType === 'donate') return 'Donation provider';
  return costGroup === 'free' ? 'Community provider' : 'Repair provider';
}

/**
 * Writes and sorts all the cards for the search page. It works like `adaptRepairOptions` with a
 * simpler order: free ones first, then the closest.
 */
export function adaptSearchOptions(
  locations: Location[],
  serviceType: ServiceType,
  category?: ItemCategory,
): RepairOption[] {
  const activities = SERVICE_TYPE_ACTIVITIES[serviceType];
  // A place without a fitting service gets no card.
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
        // Someone who picked a group only sees places that take it. Without a group, all we can
        // say is "call first".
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

  // Two listings of the same place become one.
  const uniqueOptions = [
    ...new Map(options.map((option) => [canonicalProviderKey(option), option])).values(),
  ];

  // Free first, then paid, then unknown. Within each, the closest comes first, and places
  // without a distance come last.
  const groupOrder: Record<CostGroup, number> = { free: 0, paid: 1, unknown: 2 };
  const distanceByLocationId = new Map(
    locations.map((location) => [location.id, location.distanceMiles]),
  );
  /** How far away a card's place is. When we do not know, it goes to the end of the line. */
  const distanceOf = (option: RepairOption): number =>
    distanceByLocationId.get(option.locationId) ?? Number.POSITIVE_INFINITY;
  return uniqueOptions.sort(
    (a, b) =>
      groupOrder[a.costGroup] - groupOrder[b.costGroup] ||
      distanceOf(a) - distanceOf(b) ||
      a.name.localeCompare(b.name),
  );
}


/** Gives the four answers on a card, always in the same order: cost, distance, hours, and items. */
export function optionFacts(option: RepairOption): string[] {
  const cost =
    option.costGroup === 'free'
      ? 'Listed as free'
      : option.costGroup === 'paid'
        ? 'Paid service; price not provided'
        : 'Cost not provided';
  return [cost, option.distance, option.timing, option.acceptedItems];
}

/** Says in one sentence how a place helps to reuse things, or nothing when it does not. */
export function reuseActivitySentence(activities: string[]): string | undefined {
  const words = REUSE_ACTIVITIES.filter((entry) => activities.includes(entry.activity)).map(
    (entry) => entry.placeWords,
  );
  const unique = [...new Set(words)];
  if (unique.length === 0) return undefined;
  // Each part starts with a small letter, so the sentence needs a capital.
  const sentence = unique.join('; ');
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

/**
 * Counts how many places offer each way of reusing something. A zero is kept too, since "nobody
 * nearby lends tools" is worth knowing.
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

/** Counts how many places recycle each group of items. */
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

/** The names of the groups as a visitor reads them. A group without an entry keeps its own name. */
export const RECYCLE_CATEGORY_WORDS: Record<string, string> = {
  clothing: 'Clothing or textiles',
  electronics: 'Electronics',
  shoes: 'Shoes',
  tools: 'Tools',
};

/** One line of the "who recycles what" list. */
export interface RecycleCoverageRow {
  /** The group, or the item itself when it is in no group. */
  label: string;
  /** How many places take it. */
  count: number;
}

/** Builds that list for the visitor's own items. Two items from the same group share a line. */
export function recycleCoverageRows(
  items: RepairItem[],
  options: RepairOption[],
): RecycleCoverageRow[] {
  // Count the places for each group, and all recycling places together.
  const counts = countRecycleOptionsByCategory(options);
  const totalRecycle = options.filter((option) => option.activities.includes('recycle')).length;
  const rows: RecycleCoverageRow[] = [];
  const seen = new Set<string>();
  // One line for each group, however many items belong to it.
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

