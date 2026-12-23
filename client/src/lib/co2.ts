/**
 * @fileoverview co2.ts
 *
 * Turns "I repaired a toaster" into numbers people can picture.
 *
 * These are rough estimates for encouragement. No source is written down for them, so nothing
 * official should rely on them, and they are never sent to the server.
 */

/** Roughly how many kilograms of CO2 each kind of action keeps out of the air. */
export const CO2_PER_ACTION: Record<string, number> = {
  repair: 5.8,
  donate: 3.2,
  swap: 4.5,
  recycle: 1.5,
  mend: 2.8,
  refurbish: 6.2,
  compost: 0.8,
};

/**
 * How many credits the activity log shows for each kind of action. The neighborhood totals on
 * the impact page follow different rules, which live on the server.
 */
export const CREDITS_PER_ACTION: Record<string, number> = {
  repair: 2,
  donate: 2,
  swap: 3,
  recycle: 1,
  mend: 2,
  refurbish: 3,
  compost: 1,
};

/**
 * Puts a weight of CO2 into terms anyone can picture: phone charges.
 *
 * A tiny amount gets "Every bit helps!", because "charging your phone 0 times" would discourage
 * people.
 */
export function getEquivalency(co2Kg: number): string {
  const phoneCharges = Math.round(co2Kg * 16.5);
  if (phoneCharges > 0) return `Like charging your phone ${phoneCharges} times`;
  return `Every bit helps!`;
}

/** Works out the numbers for one action. An action we do not know counts as zero. */
export function estimateImpact(actionType: string) {
  const co2 = CO2_PER_ACTION[actionType] || 0;
  const credits = CREDITS_PER_ACTION[actionType] || 0;
  return { co2, credits, equivalency: getEquivalency(co2) };
}

/** Works out the numbers for several actions together, and says how many there were. */
export function estimateMultiImpact(actionTypes: string[]) {
  const co2 = actionTypes.reduce((sum, a) => sum + (CO2_PER_ACTION[a] || 0), 0);
  const credits = actionTypes.reduce((sum, a) => sum + (CREDITS_PER_ACTION[a] || 0), 0);
  return {
    co2: Math.round(co2 * 10) / 10,
    credits,
    equivalency: getEquivalency(co2),
    count: actionTypes.length,
  };
}
