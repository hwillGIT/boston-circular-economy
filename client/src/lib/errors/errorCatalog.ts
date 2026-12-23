/**
 * @fileoverview errorCatalog.ts
 *
 * Think of this file as a phrase book. A browser says "TypeError: Failed to fetch". A visitor
 * needs to hear "We could not reach the server", and what to do next. This file knows both
 * languages.
 *
 * To add a message, add it to `ERROR_CATALOG`. Say what happened in everyday words, then what
 * the visitor can do. Only promise that something is saved where the page knows that it is.
 */

import { ApiError, requestIdOf } from '../api/client';

/**
 * What the visitor can do about it. It decides which button we show.
 *
 * - `retry`: do the same thing again.
 * - `reload`: load the whole page again.
 * - `fix`: change something first, so a button would not help.
 */
export type NextStep = 'retry' | 'reload' | 'fix';

/** One entry in the phrase book. */
export interface ErrorDefinition {
  /** A short name for people who look after the site. It never changes, so logs stay searchable. */
  readonly code: string;
  /** What the visitor reads. */
  readonly message: string;
  /** What the visitor can do. */
  readonly nextStep: NextStep;
}

/** Everything that can go wrong, in the words of a visitor. */
export const ERROR_CATALOG = {
  INVALID_FORM: {
    code: 'VALID_001',
    message: 'Something in the form is missing or not right. Check the fields and try again.',
    nextStep: 'fix',
  },
  CLINIC_KEY_NEEDED: {
    code: 'AUTH_401',
    message: 'This page is for clinics. Check your clinic key and try again.',
    nextStep: 'fix',
  },
  NOT_FOUND: {
    code: 'RES_004',
    message: 'We could not find that. It may have been changed or removed.',
    nextStep: 'fix',
  },
  TOO_MANY_REQUESTS: {
    code: 'RATE_429',
    message: 'That was a lot at once. Wait a minute and try again.',
    nextStep: 'retry',
  },
  SERVER_FAULT: {
    code: 'SYS_500',
    message: 'Something went wrong on our side. Try again in a few minutes.',
    nextStep: 'retry',
  },
  NOT_AVAILABLE: {
    code: 'SYS_503',
    message: 'This part of the site is not available right now. Try again in a few minutes.',
    nextStep: 'retry',
  },
  OFFLINE: {
    code: 'NET_001',
    message: 'You seem to be offline. Connect to the internet and try again.',
    nextStep: 'retry',
  },
  TIMED_OUT: {
    code: 'NET_002',
    message: 'That took longer than expected. Check your connection and try again.',
    nextStep: 'retry',
  },
  UNREACHABLE: {
    code: 'NET_003',
    message: 'We could not reach the server. Check your connection and try again.',
    nextStep: 'retry',
  },
  NEWER_VERSION: {
    code: 'UI_001',
    message: 'There is a newer version of this site. Reload the page to get it.',
    nextStep: 'reload',
  },
  PAGE_CRASHED: {
    code: 'UI_002',
    message: 'We could not show this page. Reload it to keep going.',
    nextStep: 'reload',
  },
} as const satisfies Record<string, ErrorDefinition>;

/** An error that was looked up in the phrase book. */
export interface MappedFrontendError extends ErrorDefinition {
  /** The reference code of the failed request, when the server gave one. */
  readonly requestId: string | null;
  /** The error as it came, for the log. Visitors never see it. */
  readonly originalError: unknown;
}

/** Which entry belongs to which answer of the server. */
const BY_STATUS: Readonly<Record<number, ErrorDefinition>> = {
  400: ERROR_CATALOG.INVALID_FORM,
  401: ERROR_CATALOG.CLINIC_KEY_NEEDED,
  403: ERROR_CATALOG.CLINIC_KEY_NEEDED,
  404: ERROR_CATALOG.NOT_FOUND,
  408: ERROR_CATALOG.TIMED_OUT,
  422: ERROR_CATALOG.INVALID_FORM,
  429: ERROR_CATALOG.TOO_MANY_REQUESTS,
  501: ERROR_CATALOG.NOT_AVAILABLE,
  503: ERROR_CATALOG.NOT_AVAILABLE,
};

/** How browsers say that a part of the site could not be loaded. Each has its own words. */
const MISSING_PART =
  /Loading chunk \S+ failed|dynamically imported module|Importing a module script failed/i;

/** How browsers say that a request never got an answer. */
const NO_ANSWER = /Failed to fetch|NetworkError|Load failed|network error/i;

/**
 * Says whether a request was cancelled on purpose, for example because the visitor went to
 * another page. Nothing went wrong then, and nobody needs to hear about it.
 */
export function wasCancelled(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

/**
 * Finds the entry for an error. The order matters, since some errors look alike: a browser
 * without a connection reports "Failed to fetch" as well.
 */
function lookUp(error: unknown): ErrorDefinition {
  if (error instanceof ApiError) return BY_STATUS[error.status] ?? ERROR_CATALOG.SERVER_FAULT;
  if (!(error instanceof Error)) return ERROR_CATALOG.PAGE_CRASHED;

  const partMissing = MISSING_PART.test(error.message);
  if (partMissing || NO_ANSWER.test(error.message)) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return ERROR_CATALOG.OFFLINE;
    return partMissing ? ERROR_CATALOG.NEWER_VERSION : ERROR_CATALOG.UNREACHABLE;
  }
  if (error.name === 'TimeoutError') return ERROR_CATALOG.TIMED_OUT;
  return ERROR_CATALOG.PAGE_CRASHED;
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
 * Puts the reference code behind a sentence, for pages that explain a failure in their own words.
 *
 * The server writes the same code in its log, next to the cause. A visitor who mentions it in the
 * feedback form leads us straight there. Without a code, for example when the connection was lost,
 * the sentence stays as it is.
 */
export function withReference(sentence: string, error: unknown): string {
  const code = requestIdOf(error);
  return code ? `${sentence} Reference code: ${code}.` : sentence;
}
