/**
 * @fileoverview repairRequests.test.ts
 *
 * Checks how the site talks to the server about repair requests, mostly when things go wrong. A
 * visitor should read why something was refused, and never a technical message.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeStage, findClinic, getRepairRequest, refusalReason } from './repairRequests';

/** Pretends to be the server, with one answer. */
function answer(status: number, body?: unknown) {
  const response = () =>
    body === undefined ? new Response(null, { status }) : Response.json(body, { status });
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => response()));
}

/** Waits for something to fail, and hands over the failure. */
const caught = (promise: Promise<unknown>) =>
  promise.then(
    () => undefined,
    (error: unknown) => error,
  );

beforeEach(() => vi.stubGlobal('localStorage', { getItem: () => null }));
afterEach(() => vi.unstubAllGlobals());

/** Finding out whether a place takes requests through this site. */
describe('findClinic', () => {
  const roslindale = { location_id: 'a1', name: 'Roslindale Fix-It Clinic' };

  it('gives the clinic at a location, and nothing for any other place', async () => {
    answer(200, [roslindale]);
    expect(await findClinic('a1')).toEqual(roslindale);
    expect(await findClinic('b2')).toBeUndefined();
  });

  it.each([404, 503])('gives nothing when the server answers %i, so the page still opens', async (status) => {
    answer(status, { detail: 'Not Found' });
    expect(await findClinic('a1')).toBeUndefined();
  });
});

/** Moving a request along, with the clinic's key. */
describe('changeStage', () => {
  it('sends the change and the clinic key together', async () => {
    answer(204);
    await changeStage('secret', '7X9K4MRT', { stage: 'triaged' });
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/clinic/repair-requests/7X9K4MRT/stage',
      expect.objectContaining({
        method: 'POST',
        body: '{"stage":"triaged"}',
        headers: expect.objectContaining({ Authorization: 'Bearer secret' }),
      }),
    );
  });
});

/** Picking the sentence a visitor can read out of a refusal. */
describe('refusalReason', () => {
  it('reads the explanation from `message` as well as `detail`', async () => {
    answer(422, { code: 'INVALID_INPUT', message: 'Call the clinic.' });
    expect(refusalReason(await caught(getRepairRequest('x')))).toBe('Call the clinic.');
  });

  it('reads the sentence of the server', async () => {
    answer(422, { detail: 'Choose an appointment time in the future.' });
    expect(refusalReason(await caught(getRepairRequest('x')))).toBe(
      'Choose an appointment time in the future.',
    );
  });

  it('gives nothing for a list of field errors, a server fault, or a lost connection', async () => {
    answer(422, { detail: [{ loc: ['body', 'email'], msg: 'String should match' }] });
    expect(refusalReason(await caught(getRepairRequest('x')))).toBeUndefined();
    answer(503, { detail: 'This part of the site is not available yet.' });
    expect(refusalReason(await caught(getRepairRequest('x')))).toBeUndefined();
    expect(refusalReason(new TypeError('Failed to fetch'))).toBeUndefined();
  });
});
