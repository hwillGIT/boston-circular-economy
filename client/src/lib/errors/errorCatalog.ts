/**
 * @fileoverview errorCatalog.ts
 *
 * What is an error catalog? Things go wrong in every app: the internet drops out, a server breaks, or
 * someone skips a question. A computer describes that in its own language, such as "TypeError: Failed
 * to fetch". An error catalog is a phrase book. For everything that can go wrong, it holds the words a
 * person understands.
 *
 * How this file works:
 *
 * 1. Every error has one entry. The line above it says when the error happens and what the visitor was
 *    doing.
 * 2. The `code` is its name for the people who look after the site. It never changes once it is in use,
 *    like a license plate, so an old log stays readable. Four of them, such as `INVALID_INPUT`, are the
 *    names our server gives to the most common problems. See `server/src/api/answers.py`.
 * 3. The `title`, `message`, and `hint` are what the visitor reads.
 * 4. `explainError.ts` looks up the entry when something goes wrong, and the page shows it.
 *
 * Who does what:
 *
 * - Developers add the entry, with a first try at the words. Whoever forgets gets help: a program on
 *   GitHub adds the entry and marks it with "Words: draft". See `scripts/complete-error-catalog.mjs`.
 * - The product team writes the final words, and removes "Words: draft". Say what happened in everyday
 *   words, and then what the visitor can do. Leave words in curly braces, such as `{zip}`, as they are.
 *   They are like the blanks on a form: the site fills in the real value.
 */

/**
 * What the visitor can do about it. Think of the sign on a closed shop door: it says "Back in five
 * minutes" or "Use the other entrance". This tells the writer which button stands below the message.
 *
 * - `retry`: do the same thing again.
 * - `reload`: load the whole page again.
 * - `fix`: change something first, or go somewhere else.
 */
export type NextStep = 'retry' | 'reload' | 'fix';

/** One entry in the phrase book. Every entry has the same parts, so none can be forgotten. */
export interface ErrorDefinition {
  /** A short name for the people who look after the site. */
  readonly code: string;
  /** The headline, where the page has room for one. */
  readonly title?: string;
  /** What the visitor reads. */
  readonly message: string;
  /** An extra sentence for below a list of problems. */
  readonly hint?: string;
  /** What the visitor can do. */
  readonly nextStep: NextStep;
  /** The number the server answers with. It is 0 for an error that does not come from one answer. */
  readonly httpStatus: number;
}

/** An entry with a headline, for the places that cannot do without one. */
export type TitledError = ErrorDefinition & { readonly title: string };

/** Everything that can go wrong, page by page. */
export const ERROR_CATALOG = {
  // ---------------------------------------------------------------------------------------------
  // Any page. These show when a page has no better words of its own.
  // ---------------------------------------------------------------------------------------------

  /** When: the server refuses a form because a field is missing or wrong, and names no reason. */
  VALIDATION_ERROR: {
    code: 'INVALID_INPUT',
    title: 'Something went wrong',
    message: 'Something in the form is missing or not right. Check the fields and try again.',
    nextStep: 'fix',
    httpStatus: 422,
  },
  /** When: a clinic opens its requests, or changes one, with a key that is missing or wrong. */
  UNAUTHORIZED: {
    code: 'AUTH_401',
    title: 'Something went wrong',
    message: 'This clinic key does not work.',
    nextStep: 'fix',
    httpStatus: 401,
  },
  /** When: a page asks for something that is not there, and has no words of its own for that. */
  RESOURCE_NOT_FOUND: {
    code: 'RES_004',
    title: 'Something went wrong',
    message: 'We could not find that. It may have been changed or removed.',
    nextStep: 'fix',
    httpStatus: 404,
  },
  /** When: someone sends a lot at once. Our server has no limit. The company that hosts it can have one. */
  RATE_LIMITED: {
    code: 'RATE_429',
    title: 'Something went wrong',
    message: 'That was a lot at once. Wait a minute and try again.',
    nextStep: 'retry',
    httpStatus: 429,
  },
  /** When: something breaks on the server that nobody expected. */
  INTERNAL_SERVER_ERROR: {
    code: 'INTERNAL_SERVER_ERROR',
    title: 'Something went wrong',
    message: 'Something went wrong on our side. Try again in a few minutes.',
    nextStep: 'retry',
    httpStatus: 500,
  },
  /** When: the server runs, and its database does not answer. */
  DATABASE_UNAVAILABLE: {
    code: 'SYS_503',
    title: 'Something went wrong',
    message: 'This part of the site is not available right now. Try again in a few minutes.',
    nextStep: 'retry',
    httpStatus: 503,
  },
  /** When: the visitor's phone or computer has no internet connection. */
  NETWORK_OFFLINE: {
    code: 'NET_001',
    title: 'Something went wrong',
    message: 'You seem to be offline. Connect to the internet and try again.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: an answer takes too long. Our site sets no limit. The company that hosts it can have one. */
  REQUEST_TIMEOUT: {
    code: 'NET_002',
    title: 'Something went wrong',
    message: 'That took longer than expected. Check your connection and try again.',
    nextStep: 'retry',
    httpStatus: 408,
  },
  /** When: there is an internet connection, and our server does not answer. */
  SERVER_UNREACHABLE: {
    code: 'NET_003',
    title: 'Something went wrong',
    message: 'We could not reach the server. Check your connection and try again.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: we put a new version online while someone had the old one open. */
  CHUNK_LOAD_FAILED: {
    code: 'UI_001',
    title: 'Something went wrong',
    message: 'There is a newer version of this site. Reload the page to get it.',
    nextStep: 'reload',
    httpStatus: 0,
  },
  /** When: a page breaks while the browser draws it. */
  CLIENT_RENDER_ERROR: {
    code: 'UI_002',
    title: 'Something went wrong',
    message: 'We could not show this page. Reload it to keep going.',
    nextStep: 'reload',
    httpStatus: 0,
  },
  /** When: the address does not belong to any page. */
  PAGE_NOT_FOUND: {
    code: 'LINK_001',
    title: 'We could not find that page.',
    message:
      'This address does not match a page in the tool. The link may be mistyped, or the page may have moved.',
    nextStep: 'fix',
    httpStatus: 0,
  },

  // ---------------------------------------------------------------------------------------------
  // The questions: goal, items, priority, and travel.
  // ---------------------------------------------------------------------------------------------

  /** When: someone goes on without choosing a goal, such as repair or reuse. */
  GOAL_MISSING: {
    code: 'VALID_002',
    message: 'Choose one goal to continue.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: someone goes on while an item has no type, such as clothing or a tool. */
  ITEM_TYPE_MISSING: {
    code: 'VALID_003',
    message: 'Choose an item type for every item.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: someone goes on without saying what matters most, such as money or time. */
  PRIORITY_MISSING: {
    code: 'VALID_004',
    message: 'Choose what matters most to continue.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: one or more travel questions have no answer. The next three entries follow as a list. */
  TRAVEL_ANSWERS_MISSING: {
    code: 'VALID_005',
    message: 'Check the fields below.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: nobody chose how to get around, such as walking or the T. */
  TRAVEL_MODE_MISSING: {
    code: 'VALID_006',
    message: 'Choose a travel mode.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the starting point is empty, or is no ZIP code or city. */
  TRAVEL_START_WRONG: {
    code: 'VALID_007',
    message: 'Enter a five-digit Boston ZIP code or a city name.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: nobody chose how far to travel. */
  TRAVEL_DISTANCE_MISSING: {
    code: 'VALID_008',
    message: 'Choose a travel distance.',
    nextStep: 'fix',
    httpStatus: 0,
  },

  // ---------------------------------------------------------------------------------------------
  // The results after the questions.
  // ---------------------------------------------------------------------------------------------

  /** When: the list of places does not load. */
  RESULTS_NOT_LOADED: {
    code: 'LOAD_001',
    title: 'The listings did not load',
    message:
      'We could not load preview listings right now. Your answers are still saved for this browser session.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: the site is connected to a server that has no list of places. */
  RESULTS_NOT_OFFERED: {
    code: 'SYS_003',
    title: 'The listings did not load',
    message:
      'This server does not give a provider list yet. Your answers are still saved for this browser session.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: someone opens a shared link, and the browser refuses to store the answers in it. */
  RESULTS_LINK_NOT_SAVED: {
    code: 'LINK_002',
    title: 'This link did not open',
    message:
      'This browser did not save the answers in the link, so this page shows no list. Free some browser storage, or allow storage for this site, then try again.',
    nextStep: 'reload',
    httpStatus: 0,
  },
  /** When: no place fits the answers. {kind} is repair, reuse, circular, or recycling. */
  RESULTS_NO_MATCH: {
    code: 'NONE_001',
    title: 'No {kind} match is available in the preview data',
    message:
      'Your answers are saved. Try changing the item description or choose another circular path.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: places fit the answers, and none of them has the chosen cost. */
  RESULTS_NO_FILTER_MATCH: {
    code: 'NONE_002',
    title: 'No options match this filter',
    message: 'Try another cost group. Your earlier answers will not change.',
    nextStep: 'fix',
    httpStatus: 0,
  },

  // ---------------------------------------------------------------------------------------------
  // The search page.
  // ---------------------------------------------------------------------------------------------

  /** When: the list of places does not load. */
  SEARCH_NOT_LOADED: {
    code: 'LOAD_002',
    title: 'The listings did not load',
    message: 'We could not load listings right now.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: the site is connected to a server that has no list of places. */
  SEARCH_NOT_OFFERED: {
    code: 'SYS_004',
    title: 'The listings did not load',
    message: 'This server does not give a provider list yet.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the ZIP code has five digits, and is not in Massachusetts. */
  SEARCH_ZIP_UNKNOWN: {
    code: 'VALID_009',
    title: 'The listings did not load',
    message: 'We could not find ZIP {zip} in Massachusetts. Check the five digits and try again.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: no place fits the search. {service} is repair, reuse, or donate. {what} becomes " for shoes", or nothing. */
  SEARCH_NO_MATCH: {
    code: 'NONE_003',
    title: 'No match is available in the preview data',
    message:
      'No {service} provider is listed{what} near ZIP {zip} in the preview data. Try another service type or item category.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: places fit the search, and none of them has the chosen cost. */
  SEARCH_NO_FILTER_MATCH: {
    code: 'NONE_004',
    title: 'No options match this filter',
    message: 'Try another cost group. Your search will not change.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: a search link misses something. The entries below follow as a list, and then the hint. */
  SEARCH_LINK_BROKEN: {
    code: 'LINK_003',
    title: 'We could not run this search',
    message: 'Something is missing or wrong in the link:',
    hint: 'A working search link looks like this: a five-digit ZIP code, a distance in miles, an item category, and a service type of repair, reuse, or donate.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: a search link has no ZIP code. */
  SEARCH_LINK_ZIP_MISSING: {
    code: 'LINK_004',
    message: 'The ZIP code is missing from the link.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the ZIP code in a search link does not have five digits. */
  SEARCH_LINK_ZIP_WRONG: {
    code: 'LINK_005',
    message: 'The ZIP code must be exactly five digits.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: a search link has no distance. */
  SEARCH_LINK_RADIUS_MISSING: {
    code: 'LINK_006',
    message: 'The search radius is missing from the link.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the distance in a search link is zero or less. */
  SEARCH_LINK_RADIUS_TOO_SMALL: {
    code: 'LINK_007',
    message: 'The search radius must be more than zero miles.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the distance in a search link is over the limit. {miles} is the limit. */
  SEARCH_LINK_RADIUS_TOO_LARGE: {
    code: 'LINK_008',
    message: 'The search radius must be {miles} miles or less.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: a search link asks for a group of items we do not have. */
  SEARCH_LINK_CATEGORY_WRONG: {
    code: 'LINK_009',
    message: 'The item category must be shoes, electronics, clothing, books, furniture, or tools.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: a search link does not say repair, reuse, or donate. */
  SEARCH_LINK_SERVICE_MISSING: {
    code: 'LINK_010',
    message: 'The service type is missing from the link.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: a search link asks for a service we do not have. */
  SEARCH_LINK_SERVICE_WRONG: {
    code: 'LINK_011',
    message: 'The service type must be repair, reuse, or donate.',
    nextStep: 'fix',
    httpStatus: 0,
  },

  // ---------------------------------------------------------------------------------------------
  // The Explore page and its map.
  // ---------------------------------------------------------------------------------------------

  /** When: the places do not load. This shows in the list. */
  EXPLORE_NOT_LOADED: {
    code: 'LOAD_003',
    title: 'Could not load locations',
    message: 'We could not load the providers. Check your connection and try again.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: the site is connected to a server that has no list of places. */
  EXPLORE_NOT_OFFERED: {
    code: 'SYS_005',
    title: 'Could not load locations',
    message: 'This server does not give a provider list yet.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: no place fits the filters. This shows in the list. */
  EXPLORE_NO_MATCH: {
    code: 'NONE_005',
    title: 'No locations match your filters in this area',
    message: 'Try broadening your search',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the places do not load. This shows where the map would be. */
  MAP_WITHOUT_PLACES: {
    code: 'MAP_001',
    title: 'The providers did not load',
    message: 'The map has nothing to show. Try loading the providers again.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: the streets behind the markers do not load. The markers still work. */
  MAP_BACKGROUND_NOT_LOADED: {
    code: 'MAP_002',
    title: 'The map background did not load',
    message:
      'The list still shows all the providers — use the list to find one. Check your connection, then try the map again.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: the map does not start. */
  MAP_NOT_LOADED: {
    code: 'MAP_003',
    title: 'The map did not load',
    message: 'The list still shows all the providers — use the list to find one. Try the map again.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: this browser cannot draw maps. Trying again would not help. */
  MAP_NOT_SUPPORTED: {
    code: 'MAP_004',
    title: 'Your browser cannot show the map. The list below still shows all providers.',
    message: 'The list still shows all the providers — use the list to find one.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: no place fits the search. This shows where the map would be. */
  MAP_NO_MATCH: {
    code: 'NONE_006',
    title: 'No providers match this search',
    message:
      'Try a different search or clear a filter — the map shows only providers that match.',
    nextStep: 'fix',
    httpStatus: 0,
  },

  // ---------------------------------------------------------------------------------------------
  // The page of one place.
  // ---------------------------------------------------------------------------------------------

  /** When: the details of a place do not load. */
  OPTION_NOT_LOADED: {
    code: 'LOAD_004',
    title: 'Option details are unavailable',
    message: 'This preview listing could not be loaded.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the site is connected to a server that gives no details of places. */
  OPTION_NOT_OFFERED: {
    code: 'SYS_006',
    title: 'Option details are unavailable',
    message: 'This server does not give provider details yet.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the visitor changed the items, and this place does not take the new ones. */
  OPTION_NO_LONGER_MATCHES: {
    code: 'RES_007',
    title: 'Option details are unavailable',
    message: 'This listing no longer matches the selected items.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the place offers nothing we can show, such as repair or donation. */
  OPTION_WITHOUT_SERVICE: {
    code: 'RES_008',
    title: 'Option details are unavailable',
    message: 'This listing has no matching service.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the place loads, and the page still has nothing to show. */
  OPTION_NOT_FOUND: {
    code: 'RES_009',
    title: 'Option details are unavailable',
    message: 'We could not find this option.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the link to a place is not written the right way. */
  OPTION_LINK_BROKEN: {
    code: 'LINK_012',
    title: 'Option details are unavailable',
    message: 'This option link is not valid.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: someone says how a visit went without a Massachusetts ZIP code. */
  VISIT_ZIP_WRONG: {
    code: 'VALID_010',
    message: 'Enter a five-digit Massachusetts ZIP code.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: someone enters a weight no item could have. */
  VISIT_WEIGHT_WRONG: {
    code: 'VALID_011',
    message: 'Enter a weight between 0 and 500 pounds, or leave it blank.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the answer about a visit does not reach the server. */
  VISIT_NOT_SAVED: {
    code: 'SAVE_001',
    message: 'Your answer was not saved. Try again.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: an activity, such as "I repaired a lamp", does not reach the server. {cause} is an entry for any page. */
  ACTIVITY_NOT_SAVED: {
    code: 'SAVE_002',
    message: 'Your activity was not saved. {cause}',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: the site is connected to a server that keeps no activities. */
  ACTIVITY_NOT_OFFERED: {
    code: 'SYS_007',
    message: 'This server does not record activities yet.',
    nextStep: 'fix',
    httpStatus: 0,
  },

  // ---------------------------------------------------------------------------------------------
  // Signing up with a place, and the confirmation.
  // ---------------------------------------------------------------------------------------------

  /** When: the sign-up form has a problem. The entries below follow as a list. */
  REGISTRATION_PROBLEMS: {
    code: 'VALID_012',
    message: 'There is a problem with your registration:',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the name is empty. */
  REGISTRATION_NAME_MISSING: {
    code: 'VALID_013',
    message: 'Enter your name.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the contact is empty, or is no phone number or email address. */
  REGISTRATION_CONTACT_WRONG: {
    code: 'VALID_014',
    message: 'Enter a phone number or an email address.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the sign-up does not reach the server. */
  REGISTRATION_NOT_SAVED: {
    code: 'SAVE_003',
    message: 'Your request could not be recorded. Check your connection and try again.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: the site is connected to a server that takes no sign-ups. */
  REGISTRATION_NOT_OFFERED: {
    code: 'SYS_008',
    message: 'This server does not accept registrations yet. Contact the provider directly.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the confirmation does not load. */
  CONFIRMATION_NOT_LOADED: {
    code: 'LOAD_005',
    title: 'The confirmation did not load',
    message: 'We could not load the registration right now. Your request is still recorded.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: someone opens the confirmation in another tab or on another device. */
  CONFIRMATION_IN_OTHER_TAB: {
    code: 'RES_010',
    title: 'We cannot show this registration here',
    message:
      'The name and contact of a registration stay in the browser tab that sent it. Open this page in that tab, or contact the provider.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: a confirmation link misses something. LINK_014 and LINK_015 can follow as a list. */
  CONFIRMATION_LINK_BROKEN: {
    code: 'LINK_013',
    title: 'We could not find this registration',
    message:
      'This confirmation link does not name a registration we have recorded. The link may be mistyped, or the registration may have been recorded for a different provider.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the number of the sign-up in a link is missing or wrong. */
  LINK_REGISTRATION_WRONG: {
    code: 'LINK_014',
    message: 'Registration is missing or not a valid number.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the place in a link is missing or wrong. */
  LINK_PROVIDER_WRONG: {
    code: 'LINK_015',
    message: 'Provider is missing or not valid.',
    nextStep: 'fix',
    httpStatus: 0,
  },

  // ---------------------------------------------------------------------------------------------
  // The repair form.
  // ---------------------------------------------------------------------------------------------

  /** When: the name of the place does not load, so the form cannot open. */
  REPAIR_FORM_NOT_LOADED: {
    code: 'LOAD_006',
    title: 'The repair form did not load',
    message: 'We could not load the provider right now. Your answers are not lost.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: a link to the form names no place. LINK_014 and LINK_015 can follow as a list. */
  REPAIR_FORM_LINK_BROKEN: {
    code: 'LINK_016',
    title: 'We could not open this repair form',
    message:
      'This repair-form link does not name a provider. The link may be mistyped, or it may have been shared without the provider.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the visitor has not said what the item is. This shows next to the gray button. */
  REPAIR_ITEM_MISSING: {
    code: 'VALID_015',
    message: 'Enter your item first.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the visitor has not said what is wrong with it. This shows next to the gray button. */
  REPAIR_PROBLEM_MISSING: {
    code: 'VALID_016',
    message: 'Describe what is wrong with it first.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the name or email address is empty. This shows next to the gray button. */
  REPAIR_CONTACT_MISSING: {
    code: 'VALID_017',
    message: 'Add your name and email first.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the same, for a clinic that takes requests through the site and needs a ZIP code too. */
  REPAIR_CONTACT_OR_ZIP_MISSING: {
    code: 'VALID_018',
    message: 'Add your name, email, and ZIP code first.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: someone sends the form without agreeing to the waiver. */
  REPAIR_WAIVER_MISSING: {
    code: 'VALID_019',
    message: 'Tick this box to continue.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the request does not reach the clinic. {cause} is an entry for any page. */
  REPAIR_REQUEST_NOT_SENT: {
    code: 'SAVE_004',
    message: 'Your request was not sent. {cause}',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: the place stopped taking requests while someone filled in the form. */
  REPAIR_PLACE_TAKES_NO_REQUESTS: {
    code: 'RES_006',
    message: 'This place does not receive repair requests here.',
    nextStep: 'fix',
    httpStatus: 404,
  },

  // ---------------------------------------------------------------------------------------------
  // Following a request.
  // ---------------------------------------------------------------------------------------------

  /** When: someone enters a tracking code we do not know. */
  TRACKING_CODE_UNKNOWN: {
    code: 'RES_011',
    title: 'We do not have a request with this code',
    message: 'Check the code for a missing or extra letter.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: a request does not load. */
  TRACKING_NOT_LOADED: {
    code: 'LOAD_007',
    title: 'Your request did not load',
    message: 'Your request is safe. We could not reach it just now.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: someone cancels a request, and that does not reach the server. */
  CANCEL_NOT_SAVED: {
    code: 'SAVE_005',
    message: 'Your request was not cancelled. Try again.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: someone cancels a request, and the clinic already has the item. */
  CLINIC_HAS_ITEM: {
    code: 'DOM_002',
    message: 'The clinic has your item. Call the clinic to change this request.',
    nextStep: 'fix',
    httpStatus: 422,
  },

  // ---------------------------------------------------------------------------------------------
  // The page for clinics. A key that does not work is AUTH_401, at the top.
  // ---------------------------------------------------------------------------------------------

  /** When: the requests of a clinic do not load. */
  CLINIC_REQUESTS_NOT_LOADED: {
    code: 'LOAD_008',
    title: 'The requests did not load',
    message: 'Check your connection.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: a clinic moves a request to its next stage, and that does not reach the server. */
  STAGE_NOT_SAVED: {
    code: 'SAVE_006',
    message: 'The change was not saved. Try again.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: a clinic or a visitor changes a request that no longer exists. */
  REQUEST_UNKNOWN: {
    code: 'RES_005',
    message: 'We do not have a request with this code.',
    nextStep: 'fix',
    httpStatus: 404,
  },
  /** When: a clinic or a visitor changes a request that is finished or cancelled. */
  REQUEST_FINISHED: {
    code: 'DOM_001',
    message: 'This request is finished and cannot change.',
    nextStep: 'fix',
    httpStatus: 422,
  },
  /** When: a clinic skips a stage, or someone else moved the request first. {current} and {target} are stages. */
  STEP_NOT_ALLOWED: {
    code: 'DOM_003',
    message:
      'This request is now {current}, so it cannot move to {target}. Reload the page to see the latest.',
    nextStep: 'reload',
    httpStatus: 422,
  },
  /** When: a clinic plans an appointment without a time, or in the past. */
  APPOINTMENT_NOT_IN_FUTURE: {
    code: 'DOM_004',
    message: 'Choose an appointment time in the future.',
    nextStep: 'fix',
    httpStatus: 422,
  },
  /** When: a clinic closes a request without giving a reason. */
  CLOSING_REASON_MISSING: {
    code: 'DOM_005',
    message: 'Tell the visitor why the clinic is closing this request.',
    nextStep: 'fix',
    httpStatus: 422,
  },

  // ---------------------------------------------------------------------------------------------
  // The impact page.
  // ---------------------------------------------------------------------------------------------

  /** When: the totals per ZIP code do not load. */
  IMPACT_NOT_LOADED: {
    code: 'LOAD_009',
    title: 'The totals did not load',
    message: 'We could not reach the totals just now.',
    nextStep: 'retry',
    httpStatus: 0,
  },

  // ---------------------------------------------------------------------------------------------
  // Feedback.
  // ---------------------------------------------------------------------------------------------

  /** When: someone sends feedback without choosing a subject. */
  FEEDBACK_SUBJECT_MISSING: {
    code: 'VALID_020',
    message: 'Choose what your feedback is about.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: someone sends feedback without a message. */
  FEEDBACK_MESSAGE_MISSING: {
    code: 'VALID_021',
    message: 'Tell us what is wrong.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the message is too long. */
  FEEDBACK_MESSAGE_TOO_LONG: {
    code: 'VALID_022',
    message: 'Keep your message under 2,000 characters.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the email address has a typing mistake. */
  FEEDBACK_EMAIL_WRONG: {
    code: 'VALID_023',
    message: 'Enter an email address, or leave the field blank.',
    nextStep: 'fix',
    httpStatus: 0,
  },
  /** When: the feedback does not reach the server. */
  FEEDBACK_NOT_SENT: {
    code: 'SAVE_007',
    message: 'We could not send your feedback. Try again.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: someone sends feedback, and the server does not take it yet. Our server answers this today. */
  FEEDBACK_NOT_OFFERED: {
    code: 'SERVICE_UNAVAILABLE',
    message: 'This server does not accept feedback reports yet. Your text stays in the form.',
    nextStep: 'fix',
    httpStatus: 501,
  },
  /** When: someone reports a problem with a place that is no longer listed. */
  FEEDBACK_LISTING_MISSING: {
    code: 'RES_012',
    title: 'We could not find that listing',
    message: 'The listing this report was about is missing or no longer listed.',
    nextStep: 'fix',
    httpStatus: 0,
  },

  // ---------------------------------------------------------------------------------------------
  // The server's own list of places.
  // ---------------------------------------------------------------------------------------------

  /** When: nobody has loaded any places on the server yet. The pages with a list say it in their own words. */
  PLACES_NOT_LOADED_YET: {
    code: 'LOCATION_DATA_UNAVAILABLE',
    title: 'Something went wrong',
    message: 'Location data is not available yet.',
    nextStep: 'fix',
    httpStatus: 503,
  },
} as const satisfies Record<string, ErrorDefinition>;
