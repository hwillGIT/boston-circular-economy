import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import {
  hydrateJourneyFromSearch,
  parseDecisionSearchParams,
  PreferencesStep,
  searchParamsFromJourney,
  updateJourneyState,
  useJourneyState,
  type DecisionPriority,
  type RepairMode,
} from '../../decision';

/**
 * Serves route `/decide/repair`. Renders `PreferencesStep` with the three repair questions: repair
 * mode, priority, and willing distance.
 *
 * @remarks
 * Steps in the order the route runs them:
 *
 * 1. `validateSearch` parses the URL query with `parseDecisionSearchParams`.
 * 2. `beforeLoad` merges the valid query values into the stored journey with `hydrateJourneyFromSearch`.
 *    The route keeps the goal from the stored journey or the link. A visit without a goal reaches the
 *    `PreferencesStep` guard, which navigates to `/decide`.
 * 3. `RepairPage` starts three state values from the hydrated journey: `repairMode`, `priority`,
 *    and `willingDistance`. A shared link opens with its answers filled in.
 * 4. `PreferencesStep` renders the three questions and calls one change handler per answer.
 * 5. Each change handler sets its state value and writes the value to the stored journey.
 *    It then replaces the URL with the stored journey as search parameters: `repairMode=`,
 *    `priority=`, and `distance=`.
 * 6. Continue navigates to `/decision/travel`, which asks for the location and then navigates to
 *    `/search` or `/results`.
 * 7. Back navigates to `/decide/service-type`.
 *
 * The page component owns the three values so that the URL and the store follow each answer.
 */
export const Route = createFileRoute('/decide/repair')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    hydrateJourneyFromSearch(search);
  },
  component: RepairPage,
});

function RepairPage() {
  const navigate = useNavigate();
  const journey = useJourneyState();
  // Step 3: start each state value from the journey, which `beforeLoad` hydrated before this
  // render. A shared link that carries an answer sets that value.
  const [repairMode, setRepairMode] = useState<RepairMode | undefined>(journey.repairMode);
  const [priority, setPriority] = useState<DecisionPriority | undefined>(journey.priority);
  const [willingDistance, setWillingDistance] = useState<number | undefined>(
    journey.willingDistance,
  );

  // Step 5: write the patch to the store, then replace the URL with the stored journey.
  const syncField = (patch: {
    repairMode?: RepairMode;
    priority?: DecisionPriority;
    willingDistance?: number;
  }) => {
    const stored = updateJourneyState(patch);
    void navigate({
      to: '/decide/repair',
      search: searchParamsFromJourney(stored),
      replace: true,
    });
  };

  // Step 4: `guardGoalTo` and `guardItemsTo` send a journey without a goal to `/decide`,
  // and a journey without items to `/decide/service-type`.
  return (
    <PreferencesStep
      routes={{
        self: '/decide/repair',
        next: '/decision/travel',
        back: '/decide/service-type',
        guardGoalTo: '/decide',
        guardItemsTo: '/decide/service-type',
      }}
      repairFields={{
        repairMode,
        onRepairModeChange: (value) => {
          setRepairMode(value);
          syncField({ repairMode: value });
        },
        priority,
        onPriorityChange: (value) => {
          setPriority(value);
          syncField({ priority: value });
        },
        willingDistance,
        onWillingDistanceChange: (value) => {
          setWillingDistance(value);
          syncField({ willingDistance: value });
        },
      }}
    />
  );
}
