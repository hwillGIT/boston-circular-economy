/**
 * @fileoverview GlobalErrorInterceptor.ts
 *
 * Think of this file as a safety net under a tightrope. Pages handle the problems they expect.
 * Whatever slips past them lands here, gets a code from the phrase book, and is written down in
 * one place.
 *
 * A service that collects errors can be connected later: pass it as `onError` in `main.tsx`.
 */

import { mapBrowserErrorToCatalog, wasCancelled, type MappedFrontendError } from './errorCatalog';

/**
 * Someone who writes errors down. `componentStack` tells which part of the page it was, when we
 * know.
 */
export type FrontendErrorReporter = (
  mapped: MappedFrontendError,
  context?: { componentStack?: string | null },
) => void;

/**
 * Writes an error in the browser's console, with its code in front.
 *
 * The console is only visible to the person at that computer, so nothing leaves the browser.
 */
export const reportToConsole: FrontendErrorReporter = (mapped, context) => {
  const request = mapped.requestId ? ` (request ${mapped.requestId})` : '';
  console.error(`[${mapped.code}]${request}`, mapped.originalError, context?.componentStack ?? '');
};

/** The part of the browser window we need. A test can hand us something smaller. */
type ErrorSource = Pick<Window, 'addEventListener' | 'removeEventListener'>;

/** Listens for errors that nobody else caught. */
export class GlobalErrorInterceptor {
  /** Who writes the errors down. */
  private readonly onError: FrontendErrorReporter;
  /** Where we listen. */
  private readonly target: ErrorSource;
  /** Whether we are listening now. */
  private installed = false;

  /** Gets ready. Nothing happens until `install`. */
  constructor(onError: FrontendErrorReporter = reportToConsole, target: ErrorSource = window) {
    this.onError = onError;
    this.target = target;
  }

  /** Runs when ordinary code fails, for example in a click handler. */
  private readonly handleError = (event: ErrorEvent): void => {
    this.report(event.error ?? new Error(event.message));
  };

  /** Runs when something that takes time fails, and nobody was waiting for the answer. */
  private readonly handleRejection = (event: PromiseRejectionEvent): void => {
    this.report(event.reason);
  };

  /** Looks an error up and passes it on. A request that was cancelled is no error. */
  private report(error: unknown): void {
    if (!wasCancelled(error)) this.onError(mapBrowserErrorToCatalog(error));
  }

  /** Starts listening. Calling it twice does no harm. */
  install(): void {
    if (this.installed) return;
    this.target.addEventListener('error', this.handleError);
    this.target.addEventListener('unhandledrejection', this.handleRejection);
    this.installed = true;
  }

  /** Stops listening, so a test leaves nothing behind. */
  uninstall(): void {
    this.target.removeEventListener('error', this.handleError);
    this.target.removeEventListener('unhandledrejection', this.handleRejection);
    this.installed = false;
  }
}
