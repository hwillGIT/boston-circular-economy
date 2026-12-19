import { createFileRoute } from '@tanstack/react-router';
import {
  hydrateJourneyFromSearch,
  ItemsStep,
  parseDecisionSearchParams,
  updateJourneyState,
} from '../../decision';

/**
 * Serves route `/decide/reuse`. Opens the decide flow with the goal set to `reuse` and renders the items step.
 *
 * @remarks
 * Steps in the order the route runs them:
 *
 * 1. `validateSearch` parses the URL query with `parseDecisionSearchParams`.
 * 2. `beforeLoad` merges the valid query values into the stored journey with `hydrateJourneyFromSearch`.
 * 3. `beforeLoad` sets the goal to `reuse`. The set replaces a goal from the link or from the stored
 *    journey, so every visit to this path starts a reuse journey.
 * 4. `ReusePage` renders `ItemsStep`, the same component as `/decision/items`, with a lead-in paragraph.
 * 5. On an item type change, an add, or a remove, `ItemsStep` writes the journey to the URL with a
 *    replace navigation. The copied link then carries `goal=reuse`.
 * 6. Continue navigates to `/decision/recommendation`, and the five-step flow follows through
 *    preferences and travel. The goal question is already answered.
 * 7. Back navigates to `/decide`. Back from the recommendation step navigates to `/decision/items`.
 */
export const Route = createFileRoute('/decide/reuse')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    // Steps 2 and 3: hydrate first, then set the goal, so the set wins over the hydrated value.
    hydrateJourneyFromSearch(search);
    updateJourneyState({ goal: 'reuse' });
  },
  component: ReusePage,
});

function ReusePage() {
  // Step 4: `guardGoalTo` and `guardCarriesSearch` send a journey without a goal to `/decide`
  // with its search parameters. Step 3 stores the goal before this render.
  return (
    <ItemsStep
      routes={{
        self: '/decide/reuse',
        next: '/decision/recommendation',
        back: '/decide',
        guardGoalTo: '/decide',
        guardCarriesSearch: true,
      }}
      leadIn="You are starting the reuse path: this finds donation, resale, and lending options for an item that still works."
    />
  );
}
