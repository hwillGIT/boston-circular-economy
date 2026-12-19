import { createFileRoute } from '@tanstack/react-router';
import {
  hydrateJourneyFromSearch,
  parseDecisionSearchParams,
  PreferencesStep,
} from '../../decision';

/**
 * Serves route `/decision/preferences`, step 4 of the five-step decision flow. It asks for the
 * visitor's priority and opens `/decision/travel`.
 *
 * @remarks
 * The route runs in these steps:
 * 1. `validateSearch` parses the URL search object with `parseDecisionSearchParams`.
 * 2. `beforeLoad` merges the valid values into the stored journey with `hydrateJourneyFromSearch`.
 *    The merge runs before the first render, so `PreferencesStep` starts from the priority that a
 *    shared link carries.
 * 3. `PreferencesPage` renders `PreferencesStep` with the paths of this flow. Continue opens
 *    `/decision/travel`, and Back opens `/decision/recommendation`.
 * 4. A journey without a goal navigates to `/decision/goal`. A journey without items navigates to
 *    `/decision/items`. Both redirects carry the journey as search parameters and use `replace`.
 */
export const Route = createFileRoute('/decision/preferences')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    hydrateJourneyFromSearch(search);
  },
  component: PreferencesPage,
});

function PreferencesPage() {
  return (
    <PreferencesStep
      routes={{
        self: '/decision/preferences',
        next: '/decision/travel',
        back: '/decision/recommendation',
        guardGoalTo: '/decision/goal',
        guardItemsTo: '/decision/items',
      }}
    />
  );
}
