/**
 * @fileoverview client.test.ts
 *
 * Checks what visitors read when a request to the server fails. They should get the server's
 * own explanation, and a number they can mention in feedback.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, fetchJSON, isServiceMissing, requestIdOf } from './client';

/** Pretends the server said no, with an answer of our choice. No real server is needed. */
function stubFailedFetch(status: number, body: unknown, requestId: string | null) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: false,
      status,
      statusText: status === 404 ? 'Not Found' : 'Bad Request',
      headers: { get: () => requestId },
      text: () => Promise.resolve(typeof body === 'string' ? body : JSON.stringify(body)),
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

/** What becomes of a failed answer. */
describe('fetchJSON errors (S8.3)', () => {
  it('throws the server message with the request id from the body', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null });
    stubFailedFetch(
      404,
      {
        error: {
          code: 'NOT_FOUND',
          message: 'Location not found',
          requestId: 'req-123',
        },
      },
      'req-123',
    );
    const caught = await fetchJSON('/api/v1/locations/999999').catch((err: unknown) => err);
    expect(caught).toBeInstanceOf(ApiError);
    const apiErr = caught as ApiError;
    expect(apiErr.message).toBe('Location not found');
    expect(apiErr.status).toBe(404);
    expect(apiErr.code).toBe('NOT_FOUND');
    expect(apiErr.requestId).toBe('req-123');
    expect(requestIdOf(apiErr)).toBe('req-123');
  });

  it('keeps the 400 details readable and the id from the header', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null });
    stubFailedFetch(
      400,
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid query parameters',
          requestId: 'req-456',
          details: [{ path: 'zipcode', message: 'ZIP code must be exactly five digits' }],
        },
      },
      'req-456',
    );
    const caught = await fetchJSON('/api/v1/locations?zipcode=abc').catch((err: unknown) => err);
    expect((caught as ApiError).message).toBe('Invalid query parameters');
    expect((caught as ApiError).requestId).toBe('req-456');
  });

  it('reads the code, the number, and the facts from the format of our server today', async () => {
    const body = { code: 'DOM_003', message: 'x', request_id: 'r-1', details: { current: 'submitted' } };
    stubFailedFetch(422, body, null);
    vi.stubGlobal('localStorage', { getItem: () => null });
    await expect(fetchJSON('/x')).rejects.toMatchObject({
      code: 'DOM_003',
      requestId: 'r-1',
      details: { current: 'submitted' },
    });
  });

  it('falls back to the status line for a non-JSON error page', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null });
    stubFailedFetch(404, 'Not Found', null);
    const caught = await fetchJSON('/api/v1/locations/999999').catch((err: unknown) => err);
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).message).toContain('API 404');
    expect((caught as ApiError).requestId).toBeNull();
    expect(requestIdOf(new Error('plain'))).toBeNull();
  });
});

/** How we tell "this part of the server is not running yet" from "that place does not exist". */
describe('isServiceMissing', () => {
  /** Makes a failure with a status and a message. */
  const error = (status: number, message: string) => new ApiError(status, 'UNKNOWN', message, null);

  it.each([404, 405, 501])('reads a %i without the error body as a missing service', (status) => {
    expect(isServiceMissing(error(status, `API ${status}: Not Found`))).toBe(true);
  });

  it('keeps a server message, another status, and a network failure apart', () => {
    expect(isServiceMissing(error(404, 'This listing is closed.'))).toBe(false);
    expect(isServiceMissing(error(500, 'API 500: Server Error'))).toBe(false);
    expect(isServiceMissing(new TypeError('Failed to fetch'))).toBe(false);
  });
});

/** The same question, starting from what a server really sends. */
describe('isServiceMissing on a fetched failure', () => {
  /** Sends a request that fails with this body, and asks whether the service is missing. */
  const failure = async (body: unknown) => {
    stubFailedFetch(404, body, null);
    vi.stubGlobal('localStorage', { getItem: () => null });
    return isServiceMissing(await fetchJSON('/x').catch((err: unknown) => err));
  };

  it.each([
    { detail: 'Not Found' },
    // How our server says that it does not know the address.
    { code: 'UNKNOWN_ERROR', message: 'Not Found', request_id: 'r-1', retryable: false, details: null },
    '',
    'Not Found',
    '<h1>404</h1>',
  ])(
    'reads the 404 body %j as a missing route',
    async (body) => expect(await failure(body)).toBe(true),
  );

  it.each([
    { detail: 'Location not found' },
    { detail: [{ msg: 'no such row' }] },
    // How our server says that it does not have this record.
    { code: 'RES_005', message: 'We do not have a request with this code.', request_id: 'r-1' },
  ])(
    'reads the 404 body %j as a missing record',
    async (body) => expect(await failure(body)).toBe(false),
  );
});
