/**
 * @fileoverview repairRequests.ts
 *
 * Think of this file as the counter between a visitor and a repair clinic. A visitor hands in a
 * request and gets a tracking code, like a ticket at a shoe repair shop. The clinic uses a key
 * to see its own tickets and move them along.
 */

import type { components } from '../../api/schema';
import { API_BASE, ApiError, fetchJSON } from './client';

/** Shapes that come straight from the server's code, so this file cannot drift away from it. */
type Schemas = components['schemas'];

/** Where a request stands, from `submitted` to one of its endings. */
export type RepairStage = Schemas['Stage'];
/** A place that has agreed to receive repair requests through this site. */
export type Clinic = Schemas['Clinic'];
/** The filled-in repair form. */
export type RepairRequestInput = Schemas['RepairRequestInput'];
/**
 * What anyone with the tracking code can see: the stage, the appointment, and the history. No
 * contact details, because a code can be passed around.
 */
export type RepairRequestStatus = Schemas['RepairRequestStatus'];
/** The clinic's view of a request, which adds how to reach the visitor. */
export type ClinicRepairRequest = Schemas['ClinicRepairRequest'];
/** One step a clinic takes, such as setting an appointment, with an optional note. */
export type StageChangeInput = Schemas['StageChangeInput'];

/** Where visitors send and follow requests. */
const REQUESTS = `${API_BASE}/repair-requests`;
/** Where clinics work through theirs. */
const CLINIC_REQUESTS = `${API_BASE}/clinic/repair-requests`;

/** Prepares a message that sends something to the server. */
const post = (body?: unknown): RequestInit => ({
  method: 'POST',
  body: body === undefined ? undefined : JSON.stringify(body),
});
/** Shows the clinic's key, the way a volunteer would show a badge. */
const withKey = (key: string): RequestInit => ({ headers: { Authorization: `Bearer ${key}` } });

/**
 * Finds the clinic at a place, if that place is one.
 *
 * A place that takes no requests, or a server that cannot answer, both give nothing. The page
 * then treats the place like any other, which beats showing an error for a feature the visitor
 * never asked about.
 */
export async function findClinic(locationId: string): Promise<Clinic | undefined> {
  try {
    const clinics = await fetchJSON<Clinic[]>(`${API_BASE}/clinics`);
    return clinics.find((clinic) => clinic.location_id === locationId);
  } catch {
    return undefined;
  }
}

/** Sends the repair form to the clinic. The reply holds the tracking code. */
export const submitRepairRequest = (request: RepairRequestInput) =>
  fetchJSON<RepairRequestStatus>(REQUESTS, post(request));

/** Looks up a request by its tracking code. */
export const getRepairRequest = (code: string) =>
  fetchJSON<RepairRequestStatus>(`${REQUESTS}/${encodeURIComponent(code)}`);

/** Cancels a request for the visitor. The server refuses once the clinic has the item. */
export const cancelRepairRequest = (code: string) =>
  fetchJSON<RepairRequestStatus>(`${REQUESTS}/${encodeURIComponent(code)}/cancel`, post());

/** Lists the requests of the clinic that owns this key. */
export const getClinicRequests = (key: string) =>
  fetchJSON<ClinicRepairRequest[]>(CLINIC_REQUESTS, withKey(key));

/** Moves a request to its next stage. The server decides whether that step is allowed. */
export const changeStage = (key: string, code: string, change: StageChangeInput) =>
  fetchJSON<void>(`${CLINIC_REQUESTS}/${encodeURIComponent(code)}/stage`, {
    ...post(change),
    ...withKey(key),
  });

/**
 * Finds the sentence the server wrote to explain a "no", such as "The clinic has your item."
 *
 * It gives nothing for a lost connection or a server fault, since those come with no helpful
 * sentence and the page has better words of its own.
 */
export function refusalReason(error: unknown): string | undefined {
  if (!(error instanceof ApiError) || error.status >= 500) return undefined;
  try {
    const body = JSON.parse(error.message.slice(error.message.indexOf('{'))) as {
      detail?: unknown;
      message?: unknown;
    };
    // The server is moving its explanation from `detail` to `message`. Until that is done, we
    // look at both.
    const reason = body.message ?? body.detail;
    return typeof reason === 'string' ? reason : undefined;
  } catch {
    return undefined;
  }
}
