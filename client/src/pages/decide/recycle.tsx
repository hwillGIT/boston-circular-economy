import { createFileRoute } from '@tanstack/react-router';
import {
  hydrateJourneyFromSearch,
  ItemsStep,
  parseDecisionSearchParams,
  updateJourneyState,
} from '../../decision';

/**
 * Serves route `/decide/recycle`. Opens the decide flow with the goal set to `recycle` and renders the items step.
 *
 * @remarks
 * Steps in the order the route runs them:
 *
 * 1. `validateSearch` parses the URL query with `parseDecisionSearchParams`.
 * 2. `beforeLoad` merges the valid query values into the stored journey with `hydrateJourneyFromSearch`.
 * 3. `beforeLoad` sets the goal to `recycle`. The set replaces a goal from the link or from the stored
 *    journey, so every visit to this path starts a recycle journey.
 * 4. `RecyclePage` renders `ItemsStep`, the same component as `/decision/items`, with a lead-in paragraph.
 * 5. On an item type change, an add, or a remove, `ItemsStep` writes the journey to the URL with a
 *    replace navigation. The copied link then carries `goal=recycle`.
 * 6. Continue navigates to `/decision/recommendation`, and the flow follows through preferences and
 *    travel.
 * 7. Travel navigates a recycle journey to `/results`. The `/search` contract has no recycle
 *    service type, so `travel.tsx` routes the goal `recycle` to `/results` for every location input.
 * 8. `/results` renders `RecycleCoverage` for the goal `recycle`.
 * 9. Back navigates to `/decide`. Back from the recommendation step navigates to `/decision/items`.
 */
export const Route = createFileRoute('/decide/recycle')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    // Steps 2 and 3: hydrate first, then set the goal, so the set wins over the hydrated value.
    hydrateJourneyFromSearch(search);
    updateJourneyState({ goal: 'recycle' });
  },
  component: RecyclePage,
});

function RecyclePage() {
  // Step 4: `guardGoalTo` and `guardCarriesSearch` send a journey without a goal to `/decide`
  // with its search parameters. Step 3 stores the goal before this render.
  return (
    <ItemsStep
      routes={{
        self: '/decide/recycle',
        next: '/decision/recommendation',
        back: '/decide',
        guardGoalTo: '/decide',
        guardCarriesSearch: true,
      }}
      leadIn="You are starting the recycle path: this finds a responsible end-of-life option for an item that cannot be repaired or passed on. The preview data has no recycling drop-off yet, so the results page will say what is missing and offer the nearest next step."
    />
  );
}
