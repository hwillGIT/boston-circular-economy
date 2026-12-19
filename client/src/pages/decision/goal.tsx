import { createFileRoute } from '@tanstack/react-router';
import {
  GoalStep,
  hydrateJourneyFromSearch,
  parseDecisionSearchParams,
} from '../../decision';

/**
 * Serves route `/decision/goal`, step 1 of the five-step decision flow. It asks the goal question
 * and opens `/decision/items`.
 *
 * @remarks
 * The route runs in these steps:
 * 1. `validateSearch` parses the URL search object with `parseDecisionSearchParams`.
 * 2. `beforeLoad` merges the valid values into the stored journey with `hydrateJourneyFromSearch`.
 *    The merge runs before the first render, so `GoalStep` starts from the goal that a shared link
 *    carries.
 * 3. `GoalPage` renders `GoalStep`. A goal choice replaces the URL of `/decision/goal`, and
 *    Continue navigates to `/decision/items`.
 */
export const Route = createFileRoute('/decision/goal')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    hydrateJourneyFromSearch(search);
  },
  component: GoalPage,
});

function GoalPage() {
  // Step 3: `self` is the path that `GoalStep` replaces on a goal choice, and `next` is the path
  // that Continue opens.
  return <GoalStep routes={{ self: '/decision/goal', next: '/decision/items' }} />;
}
