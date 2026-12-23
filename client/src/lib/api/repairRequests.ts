/**
 * Sends repair requests to clinics and reads them back.
 *
 * A visitor holds a tracking code. A clinic holds a key, which each clinic function takes first.
 */

import type { components } from '../../api/schema';
import { API_BASE, ApiError, fetchJSON } from './client';

type Schemas = components['schemas'];

export type RepairStage = Schemas['Stage'];
export type Clinic = Schemas['Clinic'];
export type RepairRequestInput = Schemas['RepairRequestInput'];
export type RepairRequestStatus = Schemas['RepairRequestStatus'];
export type ClinicRepairRequest = Schemas['ClinicRepairRequest'];
export type StageChangeInput = Schemas['StageChangeInput'];

const REQUESTS = `${API_BASE}/repair-requests`;
const CLINIC_REQUESTS = `${API_BASE}/clinic/repair-requests`;

const post = (body?: unknown): RequestInit => ({
  method: 'POST',
  body: body === undefined ? undefined : JSON.stringify(body),
});
const withKey = (key: string): RequestInit => ({ headers: { Authorization: `Bearer ${key}` } });

/**
 * Finds the clinic at a location.
 *
 * @returns The clinic, or `undefined` when the place receives no requests here or the server has no
 *   database. The page then works as it does for any other place.
 */
export async function findClinic(locationId: string): Promise<Clinic | undefined> {
  try {
    const clinics = await fetchJSON<Clinic[]>(`${API_BASE}/clinics`);
    return clinics.find((clinic) => clinic.location_id === locationId);
  } catch {
    return undefined;
  }
}

export const submitRepairRequest = (request: RepairRequestInput) =>
  fetchJSON<RepairRequestStatus>(REQUESTS, post(request));

export const getRepairRequest = (code: string) =>
  fetchJSON<RepairRequestStatus>(`${REQUESTS}/${encodeURIComponent(code)}`);

export const cancelRepairRequest = (code: string) =>
  fetchJSON<RepairRequestStatus>(`${REQUESTS}/${encodeURIComponent(code)}/cancel`, post());

export const getClinicRequests = (key: string) =>
  fetchJSON<ClinicRepairRequest[]>(CLINIC_REQUESTS, withKey(key));

export const changeStage = (key: string, code: string, change: StageChangeInput) =>
  fetchJSON<void>(`${CLINIC_REQUESTS}/${encodeURIComponent(code)}/stage`, {
    ...post(change),
    ...withKey(key),
  });

/**
 * Reads the sentence that the server wrote for the visitor.
 *
 * @returns The sentence of a refused request, or `undefined` for a lost connection, a server fault,
 *   or a list of field errors.
 */
export function refusalReason(error: unknown): string | undefined {
  if (!(error instanceof ApiError) || error.status >= 500) return undefined;
  try {
    const body = JSON.parse(error.message.slice(error.message.indexOf('{'))) as {
      detail?: unknown;
      message?: unknown;
    };
    // The server is moving its explanation from `detail` to `message`.
    const reason = body.message ?? body.detail;
    return typeof reason === 'string' ? reason : undefined;
  } catch {
    return undefined;
  }
}
