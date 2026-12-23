/**
 * @fileoverview resultRequestPlan.ts
 *
 * Turns what a visitor wants into what we ask the server for. "I want to pass this on" becomes
 * a list of eight services that all count as passing something on.
 */

import type { DecisionGoal } from './journeyState';
import { REUSE_ACTIVITY_NAMES, SERVICE_TYPE_ACTIVITIES } from '../lib/activities';
import type { ItemCategory, ServiceType } from './searchParams';

export {
  REUSE_ACTIVITIES,
  REUSE_ACTIVITY_NAMES,
  SERVICE_TYPE_ACTIVITIES,
  type ReuseActivity,
} from '../lib/activities';

/** One service to ask for. */
export interface ResultQuery {
  /** Its name in our data, such as `repair_free`. */
  activity: string;
  /** The most places we want for it. */
  limit: number;
}

/** The same for the search page, where a visitor can also pick a group of items. */
export interface SearchQuery {
  activity: string;
  /** The group of items. Nothing here means every group. */
  category?: string;
  limit: number;
}

/** Lists the services to ask for when someone uses the search page. */
export function resultQueriesForServiceType(
  serviceType: ServiceType,
  category?: ItemCategory,
): SearchQuery[] {
  return SERVICE_TYPE_ACTIVITIES[serviceType].map((activity) => ({
    activity,
    category,
    limit: 100,
  }));
}

/**
 * Lists the services to ask for when someone answered the guided questions. Without a goal, we
 * ask for repairs.
 */
export function resultQueriesForGoal(goal?: DecisionGoal): ResultQuery[] {
  switch (goal) {
    case 'reuse':
      // All eight ways to reuse something.
      return REUSE_ACTIVITY_NAMES.map((activity) => ({ activity, limit: 100 }));
    case 'circular':
      return [
        { activity: 'donation_drop', limit: 25 },
        { activity: 'donation_pick', limit: 25 },
        { activity: 'resale_buy', limit: 25 },
        { activity: 'resale_sell', limit: 25 },
        { activity: 'renting', limit: 25 },
        { activity: 'lending', limit: 25 },
      ];
    case 'recycle':
      // Recycling is a single service.
      return [{ activity: 'recycle', limit: 100 }];
    default:
      // Free and paid repairs. This is also what someone without a goal gets.
      return [
        { activity: 'repair_free', limit: 100 },
        { activity: 'repair_paid', limit: 100 },
      ];
  }
}
