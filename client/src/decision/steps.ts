/**
 * @fileoverview steps.ts
 *
 * The list of questions in the guided part of the site.
 */

import type { DecisionStep } from './DecisionLayout';

/**
 * The five steps, in the order the progress bar shows them. Adding a step here adds it to the
 * bar.
 */
export const DECISION_STEPS: DecisionStep[] = [
  { id: 'goal', label: 'Goal' },
  { id: 'items', label: 'Items' },
  { id: 'recommendation', label: 'Recommendation' },
  { id: 'preferences', label: 'Priorities' },
  { id: 'travel', label: 'Travel' },
];
