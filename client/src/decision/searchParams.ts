/**
 * @fileoverview searchParams.ts
 *
 * Reads and checks the address of the search page, such as
 * `/search?zipcode=02118&radius=5&service-type=repair`.
 *
 * People share these links, shorten them, and type them by hand. A mistake gets a clear
 * sentence about what is wrong instead of an empty page.
 */

import type { ServiceType } from '../lib/activities';
import { ERROR_CATALOG, type ErrorDefinition } from '../lib/errors/errorCatalog';
import { fillIn } from '../lib/errors/explainError';

/** Names the three service types that `/search` accepts. */
export type { ServiceType };

/** The groups of items the search knows. */
export type ItemCategory =
  | 'shoes'
  | 'electronics'
  | 'clothing'
  | 'books'
  | 'furniture'
  | 'tools';

/** The same groups as a list, for checking and for filling the menu. */
export const ITEM_CATEGORIES: ItemCategory[] = [
  'shoes',
  'electronics',
  'clothing',
  'books',
  'furniture',
  'tools',
];

/** The three things a visitor can search for. */
export const SERVICE_TYPES: ServiceType[] = ['repair', 'reuse', 'donate'];

/** The largest circle someone can search in. Beyond this it is no longer a search near Boston. */
export const MAX_RADIUS_MILES = 50;

/** Checks that a word is one of our groups. */
export function isItemCategory(value: string): value is ItemCategory {
  return (ITEM_CATEGORIES as string[]).includes(value);
}

/** Checks that a word is one of the three things to search for. */
function isServiceType(value: string): value is ServiceType {
  return (SERVICE_TYPES as string[]).includes(value);
}

/** What the address says, before anyone has checked it. */
export interface SearchParams {
  /**
   * The ZIP code. The router turns anything that looks like a number into one, so `02118` can
   * arrive as `2118`.
   */
  zipcode?: string | number;
  /** How many miles around it to search. */
  radius?: number;
  /** The group of items, if the visitor chose one. */
  category?: string;
  /** Repair, reuse, or donate. */
  'service-type'?: string;
}

/**
 * Picks the four answers out of the address without judging them. `checkSearchParams` does the
 * judging, so the page can explain what is wrong.
 */
export function parseSearchParams(raw: Record<string, unknown>): SearchParams {
  /** Keeps a value only when it is text. */
  const asString = (value: unknown): string | undefined =>
    typeof value === 'string' ? value : undefined;
  const zipcodeRaw = raw.zipcode;
  const zipcode =
    typeof zipcodeRaw === 'string' ||
    (typeof zipcodeRaw === 'number' && Number.isInteger(zipcodeRaw))
      ? zipcodeRaw
      : undefined;
  const radiusRaw = raw.radius;
  const radius =
    typeof radiusRaw === 'string' || typeof radiusRaw === 'number'
      ? Number(radiusRaw)
      : undefined;
  return {
    zipcode,
    radius,
    category: asString(raw.category),
    'service-type': asString(raw['service-type']),
  };
}

/**
 * The same four answers after they passed the check. A page that has these can search right
 * away.
 */
export interface ValidSearchParams {
  /** Five digits, including a zero at the front. */
  zipcode: string;
  /** Miles, more than zero and no more than the limit. */
  radius: number;
  /** The group of items. Nothing here means every group. */
  category?: ItemCategory;
  /** What to search for. */
  serviceType: ServiceType;
}

/** The verdict: either good answers, or a list of what is wrong. */
export type SearchCheck =
  | { valid: true; params: ValidSearchParams }
  | { valid: false; problems: ErrorDefinition[] };

/**
 * Checks the four answers and collects every problem at once, so nobody has to fix a link one
 * mistake at a time.
 *
 * A ZIP code that lost its first zero gets it back here.
 */
export function checkSearchParams(search: SearchParams): SearchCheck {
  // Collect every problem before giving the verdict.
  const problems: ErrorDefinition[] = [];

  // The router turned `02118` into the number 2118. This puts the zero back.
  const zipcode =
    typeof search.zipcode === 'number'
      ? String(search.zipcode).padStart(5, '0')
      : search.zipcode;

  // The ZIP code.
  if (!zipcode) {
    problems.push(ERROR_CATALOG.SEARCH_LINK_ZIP_MISSING);
  } else if (!/^\d{5}$/.test(zipcode)) {
    problems.push(ERROR_CATALOG.SEARCH_LINK_ZIP_WRONG);
  }

  // The distance.
  if (search.radius === undefined || Number.isNaN(search.radius)) {
    problems.push(ERROR_CATALOG.SEARCH_LINK_RADIUS_MISSING);
  } else if (!Number.isFinite(search.radius) || search.radius <= 0) {
    problems.push(ERROR_CATALOG.SEARCH_LINK_RADIUS_TOO_SMALL);
  } else if (search.radius > MAX_RADIUS_MILES) {
    problems.push(
      fillIn(ERROR_CATALOG.SEARCH_LINK_RADIUS_TOO_LARGE, { miles: MAX_RADIUS_MILES }),
    );
  }

  // The group of items and the kind of help. Leaving out the group means "everything".
  if (search.category !== undefined && !isItemCategory(search.category)) {
    problems.push(ERROR_CATALOG.SEARCH_LINK_CATEGORY_WRONG);
  }

  if (!search['service-type']) {
    problems.push(ERROR_CATALOG.SEARCH_LINK_SERVICE_MISSING);
  } else if (!isServiceType(search['service-type'])) {
    problems.push(ERROR_CATALOG.SEARCH_LINK_SERVICE_WRONG);
  }

  // Any problem means the address does not work. Otherwise every value has been checked by now.
  if (problems.length > 0) return { valid: false, problems };

  return {
    valid: true,
    params: {
      zipcode: zipcode as string,
      radius: search.radius as number,
      category: search.category as ItemCategory | undefined,
      serviceType: search['service-type'] as ServiceType,
    },
  };
}

/** Names what is being searched for, in the middle of a sentence. */
export function serviceTypeLabel(serviceType: ServiceType): string {
  switch (serviceType) {
    case 'repair':
      return 'repair';
    case 'reuse':
      return 'reuse';
    case 'donate':
      return 'donation';
  }
}

/** Names it as the title of the page. */
export function serviceTypeTitle(serviceType: ServiceType): string {
  switch (serviceType) {
    case 'repair':
      return 'Your repair options';
    case 'reuse':
      return 'Your reuse options';
    case 'donate':
      return 'Your donation options';
  }
}

/**
 * Keeps the search with a link to a place, so "back" returns to the same list. A broken search
 * is dropped, since going back to it would help nobody.
 */
export function searchContext(search: SearchParams): SearchParams {
  if (!checkSearchParams(search).valid) return {};
  const { zipcode, radius, category, 'service-type': serviceType } = search;
  return { zipcode, radius, category, 'service-type': serviceType };
}
