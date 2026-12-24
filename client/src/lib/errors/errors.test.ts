/**
 * @fileoverview errors.test.ts
 *
 * Checks that every kind of failure gets words a visitor can use, and that the safety net
 * catches what falls.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { ERROR_CATALOG } from './errorCatalog';
import { explainRefusal, fillIn, mapBrowserErrorToCatalog, withCause } from './explainError';
import { GlobalErrorInterceptor } from './GlobalErrorInterceptor';

/** Makes the error that a failed answer turns into. */
const answer = (status: number) => new ApiError(status, 'UNKNOWN', `API ${status}: — {"trace":"secret"}`, 'req-7');

/** Makes an error with a name of its own. */
const named = (name: string) => Object.assign(new Error('x'), { name });

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Finding the right words. */
describe('the phrase book', () => {
  it.each([
    [answer(401), 'UNAUTHORIZED'],
    [answer(404), 'RESOURCE_NOT_FOUND'],
    // Our server answers 422 when a form is not right. That is not a fault on our side.
    [answer(422), 'VALIDATION_ERROR'],
    [answer(429), 'RATE_LIMITED'],
    [answer(500), 'INTERNAL_SERVER_ERROR'],
    [answer(503), 'DATABASE_UNAVAILABLE'],
    [answer(504), 'INTERNAL_SERVER_ERROR'],
    // The same thing, in the words of Chrome, Firefox, and Safari.
    [new TypeError('Failed to fetch'), 'SERVER_UNREACHABLE'],
    [new TypeError('NetworkError when attempting to fetch resource.'), 'SERVER_UNREACHABLE'],
    [new TypeError('Load failed'), 'SERVER_UNREACHABLE'],
    [new TypeError('Failed to fetch dynamically imported module: /a.js'), 'CHUNK_LOAD_FAILED'],
    [named('TimeoutError'), 'REQUEST_TIMEOUT'],
    [new TypeError("Cannot read properties of null (reading 'name')"), 'CLIENT_RENDER_ERROR'],
    ['just a sentence', 'CLIENT_RENDER_ERROR'],
  ] as const)('puts %s under %s', (error, entry) => {
    expect(mapBrowserErrorToCatalog(error)).toMatchObject(ERROR_CATALOG[entry]);
  });

  it('only says "offline" when the browser knows that it is', () => {
    vi.stubGlobal('navigator', { onLine: false });
    expect(mapBrowserErrorToCatalog(new TypeError('Failed to fetch')).code).toBe('NET_001');
    // The server answered, so there is a connection.
    expect(mapBrowserErrorToCatalog(answer(500)).code).toBe('INTERNAL_SERVER_ERROR');
  });

  it('keeps the number of the request and hides the technical text', () => {
    const mapped = mapBrowserErrorToCatalog(answer(500));
    expect(mapped.requestId).toBe('req-7');
    expect(mapped.message).not.toMatch(/API|500|secret/);
  });

  it('finds the entry for a "no" of the server, and fills in the facts', () => {
    const moved = new ApiError(422, 'DOM_003', 'x', null, { current: 'submitted', target: 'in repair' });
    expect(explainRefusal(moved)?.message).toBe(
      'This request is now submitted, so it cannot move to in repair. Reload the page to see the latest.',
    );
    expect(mapBrowserErrorToCatalog(moved).code).toBe('DOM_003');
  });

  it('leaves the words to the page when the server names no reason', () => {
    // A form with a wrong field, a server fault, and a lost connection.
    for (const error of [answer(422), new ApiError(503, 'SYS_503', 'x', null), new TypeError('Failed to fetch')])
      expect(explainRefusal(error)).toBeUndefined();
  });

  it('says what did not happen and why', () => {
    expect(withCause(ERROR_CATALOG.REPAIR_REQUEST_NOT_SENT, answer(500)).message).toBe(
      'Your request was not sent. Something went wrong on our side. Try again in a few minutes.',
    );
  });

  it('shows a forgotten value the way it is written', () => {
    expect(fillIn(ERROR_CATALOG.SEARCH_ZIP_UNKNOWN, {}).message).toContain('{zip}');
  });

  it('gives every entry a code of its own', () => {
    const codes = Object.values(ERROR_CATALOG).map((entry) => entry.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

/** Catching what nobody else caught. */
describe('the safety net', () => {
  /** Makes an event with something extra on it, the way a browser does. */
  const event = (type: string, extra: object) => Object.assign(new Event(type), extra);

  it('writes down errors and forgotten promises, and stops when it is told to', () => {
    const [onError, page] = [vi.fn(), new EventTarget()];
    const net = new GlobalErrorInterceptor(onError, page as unknown as Window);
    net.install();
    net.install();
    page.dispatchEvent(event('error', { error: new TypeError('Load failed') }));
    page.dispatchEvent(event('unhandledrejection', { reason: answer(503) }));
    expect(onError.mock.calls.map(([mapped]) => mapped.code)).toEqual(['NET_003', 'SYS_503']);
    net.uninstall();
    page.dispatchEvent(event('error', { error: new Error('too late') }));
    expect(onError).toHaveBeenCalledTimes(2);
  });

  it('ignores a request that was cancelled on purpose', () => {
    const [onError, page] = [vi.fn(), new EventTarget()];
    new GlobalErrorInterceptor(onError, page as unknown as Window).install();
    page.dispatchEvent(event('unhandledrejection', { reason: named('AbortError') }));
    expect(onError).not.toHaveBeenCalled();
  });
});
