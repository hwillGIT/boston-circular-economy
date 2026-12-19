import { createFileRoute } from '@tanstack/react-router';
import {
  hydrateJourneyFromSearch,
  ItemsStep,
  parseDecisionSearchParams,
} from '../../decision';

/**
 * Serves route `/decision/items`, step 2 of the five-step decision flow. It collects the items and
 * opens `/decision/recommendation`.
 *
 * @remarks
 * The route runs in these steps:
 * 1. `validateSearch` parses the URL search object with `parseDecisionSearchParams`.
 * 2. `beforeLoad` merges the valid values into the stored journey with `hydrateJourneyFromSearch`.
 *    The merge runs before the first render, so `ItemsStep` starts from the items that a shared
 *    link carries.
 * 3. `ItemsPage` renders `ItemsStep` with the paths of this flow. Continue opens
 *    `/decision/recommendation`, and Back opens `/decision/goal`.
 * 4. A journey without a goal navigates to `/decision/goal` with `replace`.
 */
export const Route = createFileRoute('/decision/items')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    hydrateJourneyFromSearch(search);
  },
  component: ItemsPage,
});

function ItemsPage() {
  // Steps 3 and 4: `guardGoalTo` is the target of the missing-goal redirect. With
  // `guardCarriesSearch` false the redirect carries no search parameters, and `/decision/goal`
  // reads the goal from the stored journey.
  return (
    <ItemsStep
      routes={{
        self: '/decision/items',
        next: '/decision/recommendation',
        back: '/decision/goal',
        guardGoalTo: '/decision/goal',
        guardCarriesSearch: false,
      }}
    />
  );
}
