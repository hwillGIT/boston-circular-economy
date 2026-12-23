/**
 * @fileoverview errors.test.ts
 *
 * Checks that every kind of failure gets words a visitor can use, and that the safety net
 * catches what falls.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { ERROR_CATALOG, mapBrowserErrorToCatalog, withReference } from './errorCatalog';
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
    [answer(401), 'CLINIC_KEY_NEEDED'],
    [answer(404), 'NOT_FOUND'],
    // Our server answers 422 when a form is not right. That is not a fault on our side.
    [answer(422), 'INVALID_FORM'],
    [answer(429), 'TOO_MANY_REQUESTS'],
    [answer(500), 'SERVER_FAULT'],
    [answer(503), 'NOT_AVAILABLE'],
    [answer(504), 'SERVER_FAULT'],
    // The same thing, in the words of Chrome, Firefox, and Safari.
    [new TypeError('Failed to fetch'), 'UNREACHABLE'],
    [new TypeError('NetworkError when attempting to fetch resource.'), 'UNREACHABLE'],
    [new TypeError('Load failed'), 'UNREACHABLE'],
    [new TypeError('Failed to fetch dynamically imported module: /a.js'), 'NEWER_VERSION'],
    [named('TimeoutError'), 'TIMED_OUT'],
    [new TypeError("Cannot read properties of null (reading 'name')"), 'PAGE_CRASHED'],
    ['just a sentence', 'PAGE_CRASHED'],
  ] as const)('puts %s under %s', (error, entry) => {
    expect(mapBrowserErrorToCatalog(error)).toMatchObject(ERROR_CATALOG[entry]);
  });

  it('only says "offline" when the browser knows that it is', () => {
    vi.stubGlobal('navigator', { onLine: false });
    expect(mapBrowserErrorToCatalog(new TypeError('Failed to fetch')).code).toBe('NET_001');
    // The server answered, so there is a connection.
    expect(mapBrowserErrorToCatalog(answer(500)).code).toBe('SYS_500');
  });

  it('keeps the number of the request and hides the technical text', () => {
    const mapped = mapBrowserErrorToCatalog(answer(500));
    expect(mapped.requestId).toBe('req-7');
    expect(mapped.message).not.toMatch(/API|500|secret/);
  });

  it('adds the reference code to the words of a page, when there is one', () => {
    expect(withReference('It did not load.', answer(500))).toBe('It did not load. Reference code: req-7.');
    // The request never reached the server, so nothing about it is in the log.
    expect(withReference('It did not load.', new TypeError('Failed to fetch'))).toBe('It did not load.');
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
