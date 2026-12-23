/**
 * @fileoverview goal.tsx
 *
 * Step one of the questions: what would you like to do?
 */

import { createFileRoute } from '@tanstack/react-router';
import {
  GoalStep,
  hydrateJourneyFromSearch,
  parseDecisionSearchParams,
} from '../../decision';

/**
 * Puts this page at `/decision/goal`. Answers in the address go onto the notepad before the
 * page opens.
 */
export const Route = createFileRoute('/decision/goal')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    hydrateJourneyFromSearch(search);
  },
  component: GoalPage,
});

/** Shows the question. `GoalStep` does the work. */
function GoalPage() {
  // Tell the step which page it is on, and which one comes next.
  return <GoalStep routes={{ self: '/decision/goal', next: '/decision/items' }} />;
}
