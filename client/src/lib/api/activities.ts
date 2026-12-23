/**
 * @fileoverview activities.ts
 *
 * Sends and reads the activity log: the repairs, gifts, and swaps that a visitor writes down.
 *
 * Our server has no activity log yet, so these calls fail politely and the screens explain it.
 * The one exception is `computeImpactStats`, which only adds up numbers and needs no server.
 */

import type { Activity, ImpactStats } from '../types';
import { API_BASE, fetchJSON } from './client';

/**
 * What a visitor fills in for a new entry. The number, the CO2, and the credits are left out
 * because the server works those out, so nobody can award themselves extra credit.
 */
export type NewActivityInput = Omit<Activity, 'id' | 'co2_saved' | 'credits'>;

/* ── Activities ── */

/** Reads every activity in the log. */
export async function getActivities(): Promise<Activity[]> {
  const res = await fetchJSON<{ data: Activity[] }>(`${API_BASE}/activities`);
  return res.data;
}

/**
 * Adds one activity to the log and gives back the saved entry.
 *
 * If the connection drops, the entry may or may not have been saved. Sending it again could log
 * it twice.
 */
export async function logActivity(activity: NewActivityInput): Promise<Activity> {
  const res = await fetchJSON<{ data: Activity }>(`${API_BASE}/activities`, {
    method: 'POST',
    body: JSON.stringify(activity),
  });
  return res.data;
}

/** Removes one activity from the log. */
export async function deleteActivity(id: number | string): Promise<void> {
  await fetchJSON<unknown>(`${API_BASE}/activities/${id}`, { method: 'DELETE' });
}

/* ── Impact Stats ── */

/** Reads the totals that the server keeps for the log. */
export async function getImpactStats(): Promise<ImpactStats> {
  const res = await fetchJSON<{ data: ImpactStats }>(`${API_BASE}/activities/stats`);
  return res.data;
}

/**
 * Adds up a list of activities on the spot, without asking the server.
 *
 * A missing number counts as zero, so one incomplete entry cannot spoil the whole total.
 */
export function computeImpactStats(activities: Activity[]): ImpactStats {
  return activities.reduce(
    (acc, a) => ({
      items_diverted: acc.items_diverted + 1,
      co2_prevented: acc.co2_prevented + (a.co2_saved || 0),
      money_saved: acc.money_saved + (a.savings || 0),
      credits_earned: acc.credits_earned + (a.credits || 0),
    }),
    { items_diverted: 0, co2_prevented: 0, money_saved: 0, credits_earned: 0 },
  );
}
