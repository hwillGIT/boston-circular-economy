import type { DecisionStep } from './DecisionLayout';

/**
 * Lists the five steps of the decision journey, in the order the step indicator shows them.
 *
 * @remarks
 * Each `id` names a step and each `label` is the indicator text. `DecisionLayout` takes this list as
 * `steps`. Its `currentStep` is the 1-based position in the list: 1 for `goal`, 2 for `items`, 3 for
 * `recommendation`, 4 for `preferences`, and 5 for `travel`.
 *
 * @example
 * DECISION_STEPS.map((step) => step.label);
 * // ['Goal', 'Items', 'Recommendation', 'Priorities', 'Travel']
 */
export const DECISION_STEPS: DecisionStep[] = [
  { id: 'goal', label: 'Goal' },
  { id: 'items', label: 'Items' },
  { id: 'recommendation', label: 'Recommendation' },
  { id: 'preferences', label: 'Priorities' },
  { id: 'travel', label: 'Travel' },
];
