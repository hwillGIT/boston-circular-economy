/**
 * Defines the search URL contract of `/search`: four parameters, a parse step, and a strict check.
 *
 * The parameters are `zipcode`, `radius`, `category`, and `service-type`. `parseSearchParams` keeps
 * the raw values, so a bad value reaches the page, and the route still renders. The page reports the
 * value in plain words. `checkSearchParams` turns the raw values into typed values or a list of
 * problem sentences.
 */

import type { ServiceType } from '../lib/activities';

/** Names the three service types that `/search` accepts. */
export type { ServiceType };

/** Names the six item categories that `/search` accepts. */
export type ItemCategory =
  | 'shoes'
  | 'electronics'
  | 'clothing'
  | 'books'
  | 'furniture'
  | 'tools';

/** Lists the item categories, in the order the error sentence lists them. */
export const ITEM_CATEGORIES: ItemCategory[] = [
  'shoes',
  'electronics',
  'clothing',
  'books',
  'furniture',
  'tools',
];

/** Lists the service types, in the order the error sentence lists them. */
export const SERVICE_TYPES: ServiceType[] = ['repair', 'reuse', 'donate'];

/** Caps the search radius in miles. A radius above it is a problem in `checkSearchParams`. */
export const MAX_RADIUS_MILES = 50;

/**
 * Tells whether text is one of the six item categories.
 *
 * @param value - The text to test. The test is case-sensitive.
 * @returns `true` for `shoes`, `electronics`, `clothing`, `books`, `furniture`, and `tools`, and
 *   `false` for any other text, including `''`, `Tools`, and `toString`.
 *
 * @example
 * isItemCategory('tools'); // true
 * isItemCategory('Tools'); // false
 */
export function isItemCategory(value: string): value is ItemCategory {
  return (ITEM_CATEGORIES as string[]).includes(value);
}

function isServiceType(value: string): value is ServiceType {
  return (SERVICE_TYPES as string[]).includes(value);
}

/**
 * Holds the raw search params as the router carries them.
 *
 * @remarks
 * The router coerces a numeric-looking value to a number, so `zipcode` is a `number` for `90210` and
 * a `string` for `02131`. The type keeps the form the router gave, so the URL that the router writes
 * back stays clean: a string `'90210'` would serialize as `%2290210%22`. `checkSearchParams` turns
 * the ZIP into a five-digit string.
 */
export interface SearchParams {
  /** Holds the ZIP code, as a string or the number that the router coerced it to. */
  zipcode?: string | number;
  /** Sets the radius in miles. The value can be `NaN` when the URL text is not a number. */
  radius?: number;
  /** Holds the item category text. `checkSearchParams` tests it against the six categories. */
  category?: string;
  /** Holds the service type text. `checkSearchParams` tests it against the three service types. */
  'service-type'?: string;
}

/**
 * Reads the four search parameters from the router search object.
 *
 * @param raw - The search object from the router. The object stays unchanged.
 * @returns A new `SearchParams` with four keys. By key:
 *   - `zipcode`: a string, or an integer number. Any other value gives `undefined`.
 *   - `radius`: `Number(value)` for a string or a number. Any other type gives `undefined`. The text
 *     `''` gives 0, the text `abc` gives `NaN`, and `Infinity` stays `Infinity`.
 *   - `category` and `service-type`: a string is kept, and any other type gives `undefined`.
 *
 * @example
 * parseSearchParams({ zipcode: '02131', radius: '5', category: 'tools', 'service-type': 'repair' });
 * // { zipcode: '02131', radius: 5, category: 'tools', 'service-type': 'repair' }
 * parseSearchParams({ zipcode: 90210, radius: '', category: 1 });
 * // { zipcode: 90210, radius: 0, category: undefined, 'service-type': undefined }
 * parseSearchParams({ zipcode: 2.5, radius: 'abc' });
 * // { zipcode: undefined, radius: NaN, category: undefined, 'service-type': undefined }
 */
export function parseSearchParams(raw: Record<string, unknown>): SearchParams {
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

/** Holds the search parameters after `checkSearchParams` accepts them. */
export interface ValidSearchParams {
  /** Holds five digits, as a string. */
  zipcode: string;
  /** Holds a finite number of miles from above 0 up to `MAX_RADIUS_MILES`. */
  radius: number;
  /** Holds the item category, or `undefined` for all categories. */
  category?: ItemCategory;
  serviceType: ServiceType;
}

/** Holds the result of `checkSearchParams`: typed parameters, or one sentence for each problem. */
export type SearchCheck =
  | { valid: true; params: ValidSearchParams }
  | { valid: false; problems: string[] };

/**
 * Checks the four search parameters and returns typed values or the list of problems.
 *
 * @param search - The raw parameters from `parseSearchParams`. The object stays unchanged.
 * @returns `{ valid: true, params }` when no problem exists. `params.zipcode` is five digits,
 *   `params.radius` is the number, `params.category` is `undefined` when absent, and
 *   `params.serviceType` is the typed service type. Otherwise `{ valid: false, problems }`, with one
 *   sentence for each failed rule in the order ZIP, radius, category, service type.
 * @remarks The rules, by parameter:
 *   - `zipcode`: a number is written as a string and padded with `0` on the left to 5 characters. The
 *     text must then be exactly five digits. A missing or `''` ZIP is its own problem.
 *   - `radius`: `undefined` and `NaN` read as missing. `Infinity` and any value of 0 or less must be
 *     more than zero miles. A value above 50 is a problem.
 *   - `category`: `undefined` means all categories. Any defined value, including `''`, must be one
 *     of the six categories.
 *   - `service-type`: a missing or `''` value is its own problem. Any other value must be one of the
 *     three service types.
 *
 * @example
 * checkSearchParams({ zipcode: 2131, radius: 5, 'service-type': 'reuse' });
 * // { valid: true, params: { zipcode: '02131', radius: 5, category: undefined, serviceType: 'reuse' } }
 * checkSearchParams({ zipcode: '0213', radius: 50.5, category: 'toys', 'service-type': 'x' });
 * // { valid: false, problems: [
 * //   'The ZIP code must be exactly five digits.',
 * //   'The search radius must be 50 miles or less.',
 * //   'The item category must be shoes, electronics, clothing, books, furniture, or tools.',
 * //   'The service type must be repair, reuse, or donate.' ] }
 */
export function checkSearchParams(search: SearchParams): SearchCheck {
  // Step 1: collect one sentence for each failed rule. Step 6 returns the list or the typed values.
  const problems: string[] = [];

  // Step 2: write a numeric ZIP as a string. The router drops a leading zero, so the padding restores
  // it for any number shorter than five digits.
  const zipcode =
    typeof search.zipcode === 'number'
      ? String(search.zipcode).padStart(5, '0')
      : search.zipcode;

  // Step 3: the ZIP rules.
  if (!zipcode) {
    problems.push('The ZIP code is missing from the link.');
  } else if (!/^\d{5}$/.test(zipcode)) {
    problems.push('The ZIP code must be exactly five digits.');
  }

  // Step 4: the radius rules, from missing to too large.
  if (search.radius === undefined || Number.isNaN(search.radius)) {
    problems.push('The search radius is missing from the link.');
  } else if (!Number.isFinite(search.radius) || search.radius <= 0) {
    problems.push('The search radius must be more than zero miles.');
  } else if (search.radius > MAX_RADIUS_MILES) {
    problems.push(`The search radius must be ${MAX_RADIUS_MILES} miles or less.`);
  }

  // Step 5: the category and service-type rules. An absent category passes and means all categories.
  if (search.category !== undefined && !isItemCategory(search.category)) {
    problems.push(
      'The item category must be shoes, electronics, clothing, books, furniture, or tools.',
    );
  }

  if (!search['service-type']) {
    problems.push('The service type is missing from the link.');
  } else if (!isServiceType(search['service-type'])) {
    problems.push('The service type must be repair, reuse, or donate.');
  }

  // Step 6: any problem returns the list. Otherwise the casts are safe, because steps 3 to 5 checked
  // each value.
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

/**
 * Names a service type for use inside a sentence.
 *
 * @returns `repair` for `repair`, `reuse` for `reuse`, and `donation` for `donate`.
 *
 * @example
 * serviceTypeLabel('donate'); // 'donation'
 */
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

/**
 * Gives the page title for a service type.
 *
 * @returns `Your repair options`, `Your reuse options`, or `Your donation options`.
 *
 * @example
 * serviceTypeTitle('reuse'); // 'Your reuse options'
 */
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
 * Keeps the search params that lead back to a `/search` list.
 *
 * @param search - The search params of a page URL. The object stays unchanged.
 * @returns A new object: the four params as given when `checkSearchParams` accepts them, else `{}`.
 *
 * @example
 * searchContext({ zipcode: '02124', radius: 5, 'service-type': 'repair' });
 * // { zipcode: '02124', radius: 5, category: undefined, 'service-type': 'repair' }
 * searchContext({ zipcode: '02124' }); // {}
 */
export function searchContext(search: SearchParams): SearchParams {
  if (!checkSearchParams(search).valid) return {};
  const { zipcode, radius, category, 'service-type': serviceType } = search;
  return { zipcode, radius, category, 'service-type': serviceType };
}
