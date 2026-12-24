/**
 * @fileoverview explainError.ts
 *
 * What does it mean to explain an error? Think of an interpreter at a hospital. The doctor speaks in
 * medical terms, the patient hears plain words, and the file on the desk keeps the exact terms. This
 * file takes an error in the computer's language and finds the words for the visitor in
 * `errorCatalog.ts`. The original stays with it, for the people who look after the site.
 *
 * How this file works:
 *
 * 1. `mapBrowserErrorToCatalog` is the main interpreter. It takes any error and gives back an entry.
 * 2. `explainRefusal` handles the times our server says no on purpose, such as "The clinic has your
 *    item."
 * 3. `fillIn` and `withCause` put real values into an entry, such as a ZIP code.
 * 4. `wasCancelled` recognizes something that looks like an error and is none.
 */

import { ApiError, requestIdOf } from '../api/client';
import { ERROR_CATALOG, type ErrorDefinition, type TitledError } from './errorCatalog';

/** An error that was looked up in the phrase book. */
export interface MappedFrontendError extends ErrorDefinition {
  /**
   * The reference code of the failed request, when the server gave one. The same code stands in the
   * server's log. Visitors never see it, since it would mean nothing to them.
   */
  readonly requestId: string | null;
  /** The error as it came, for the log. Visitors never see it. */
  readonly originalError: unknown;
}

/** Every entry by its code, for answers of our server that name one. */
const BY_CODE: ReadonlyMap<string, ErrorDefinition> = new Map(
  Object.values(ERROR_CATALOG).map((entry) => [entry.code, entry]),
);

/** Which entry belongs to an answer that names no code. */
const BY_STATUS: Readonly<Record<number, ErrorDefinition>> = {
  400: ERROR_CATALOG.VALIDATION_ERROR,
  401: ERROR_CATALOG.UNAUTHORIZED,
  403: ERROR_CATALOG.UNAUTHORIZED,
  404: ERROR_CATALOG.RESOURCE_NOT_FOUND,
  408: ERROR_CATALOG.REQUEST_TIMEOUT,
  422: ERROR_CATALOG.VALIDATION_ERROR,
  429: ERROR_CATALOG.RATE_LIMITED,
  501: ERROR_CATALOG.DATABASE_UNAVAILABLE,
  503: ERROR_CATALOG.DATABASE_UNAVAILABLE,
};

/** How browsers say that a part of the site could not be loaded. Each has its own words. */
const MISSING_PART =
  /Loading chunk \S+ failed|dynamically imported module|Importing a module script failed/i;

/** How browsers say that a request never got an answer. */
const NO_ANSWER = /Failed to fetch|NetworkError|Load failed|network error/i;

/** The values for the words in curly braces. */
type Values = Readonly<Record<string, string | number>>;

/**
 * Puts real values into an entry, such as the ZIP code for `{zip}`. A value nobody gave stays as it
 * is written, so a mistake is easy to spot.
 */
export function fillIn(entry: TitledError, values: Values): TitledError;
/** The same for an entry without a headline. */
export function fillIn(entry: ErrorDefinition, values: Values): ErrorDefinition;
/** Does the work for both. */
export function fillIn(entry: ErrorDefinition, values: Values): ErrorDefinition {
  /** Replaces every `{word}` that has a value. */
  const fill = (text: string) =>
    text.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole));
  return {
    ...entry,
    message: fill(entry.message),
    ...(entry.title === undefined ? {} : { title: fill(entry.title) }),
  };
}

/**
 * Says whether a request was cancelled on purpose, for example because the visitor went to
 * another page. Nothing went wrong then, and nobody needs to hear about it.
 */
export function wasCancelled(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

/**
 * Finds the entry for a "no" of our server, such as "The clinic has your item."
 *
 * It gives nothing for a lost connection or a server fault. The page has better words for those,
 * since it knows what the visitor was doing.
 */
export function explainRefusal(error: unknown): ErrorDefinition | undefined {
  if (!(error instanceof ApiError) || error.status >= 500) return undefined;
  const entry = BY_CODE.get(error.code);
  return entry && fillIn(entry, error.details ?? {});
}

/**
 * Finds the entry for an error, like a doctor who rules things out one at a time. The order matters,
 * since some errors look alike: a browser without a connection reports "Failed to fetch" as well.
 */
function lookUp(error: unknown): ErrorDefinition {
  // 1. The server answered. Its own code comes first, then the number of the answer.
  if (error instanceof ApiError)
    return explainRefusal(error) ?? BY_STATUS[error.status] ?? ERROR_CATALOG.INTERNAL_SERVER_ERROR;

  // 2. This is not even an error, so we only know that the page failed.
  if (!(error instanceof Error)) return ERROR_CATALOG.CLIENT_RENDER_ERROR;

  // 3. Nothing came back. Ask the browser whether it is offline before we blame the server.
  const partMissing = MISSING_PART.test(error.message);
  if (partMissing || NO_ANSWER.test(error.message)) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false)
      return ERROR_CATALOG.NETWORK_OFFLINE;
    return partMissing ? ERROR_CATALOG.CHUNK_LOAD_FAILED : ERROR_CATALOG.SERVER_UNREACHABLE;
  }

  // 4. The answer took too long.
  if (error.name === 'TimeoutError') return ERROR_CATALOG.REQUEST_TIMEOUT;

  // 5. Anything else is a mistake in the page itself.
  return ERROR_CATALOG.CLIENT_RENDER_ERROR;
}

/** Turns any error into something we can show, and keeps what a developer needs. */
export function mapBrowserErrorToCatalog(error: unknown): MappedFrontendError {
  return {
    ...lookUp(error),
    requestId: requestIdOf(error),
    originalError: error,
  };
}

/**
 * Tells what did not happen and why, for an entry with `{cause}` in it: "Your request was not sent.
 * You seem to be offline."
 */
export const withCause = (entry: ErrorDefinition, error: unknown): ErrorDefinition =>
  fillIn(entry, { cause: mapBrowserErrorToCatalog(error).message });
