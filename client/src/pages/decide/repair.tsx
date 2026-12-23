/**
 * @fileoverview repair.tsx
 *
 * The page with all the repair questions together: free event or paid shop, what matters most,
 * and how far.
 */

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
 * Puts this page at `/decide/repair`. Answers in the address go onto the notepad before the
 * page opens.
 */
export const Route = createFileRoute('/decide/repair')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    hydrateJourneyFromSearch(search);
  },
  component: RepairPage,
});

/** Keeps the three answers and shows them. `PreferencesStep` draws the questions. */
function RepairPage() {
  const navigate = useNavigate();
  const journey = useJourneyState();
  // Start with what the notepad has. A shared link has filled it in by now.
  const [repairMode, setRepairMode] = useState<RepairMode | undefined>(journey.repairMode);
  const [priority, setPriority] = useState<DecisionPriority | undefined>(journey.priority);
  const [willingDistance, setWillingDistance] = useState<number | undefined>(
    journey.willingDistance,
  );

  /** Saves one answer, and writes it into the address so the page can be shared. */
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

  // Someone without a goal or without items is sent to the page that asks for them.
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
