import { useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { ChoiceCards } from './ChoiceCards';
import { DecisionLayout } from './DecisionLayout';
import { StickyActionBar } from './StickyActionBar';
import { searchParamsFromJourney, WILLING_DISTANCES } from './journeySearchParams';
import {
  updateJourneyState,
  useJourneyState,
  type DecisionPriority,
  type RepairMode,
} from './journeyState';
import { DECISION_STEPS } from './steps';

/**
 * One step serves the five-step flow and the repair alias, so each route is a prop.
 */
export interface PreferencesStepRoutes {
  /** Names the page that renders the step. A priority choice replaces this URL with the journey params. */
  self: '/decision/preferences' | '/decide/repair';
  /** Names the path that Continue opens, with the journey params. */
  next: '/decision/travel';
  /** Names the path that the back link opens. The alias skips the recommendation step. */
  back: '/decision/recommendation' | '/decide/service-type';
  /** Sends a visitor with no goal to this path. */
  guardGoalTo: '/decision/goal' | '/decide';
  /** Sends a visitor with a goal and no items to this path. */
  guardItemsTo: '/decision/items' | '/decide/service-type';
}

/**
 * Carries the three repair questions of the alias page. The page owns all three values,
 * including the priority, and passes them down with their change handlers. The step only
 * renders them.
 */
export interface RepairFields {
  /** Selects the card of this repair mode. Absent leaves every card unselected. */
  repairMode?: RepairMode;
  /** Receives the repair mode of the card the visitor picks. */
  onRepairModeChange: (value: RepairMode) => void;
  /** Replaces the local priority of the step. */
  priority?: DecisionPriority;
  /** Receives the priority of the card the visitor picks. */
  onPriorityChange: (value: DecisionPriority) => void;
  /** Sets the chosen distance in miles. The select shows `Choose a distance` when absent. */
  willingDistance?: number;
  /** Receives a distance from `WILLING_DISTANCES`. Only a selected option calls it. */
  onWillingDistanceChange: (value: number) => void;
}

/**
 * Configures `PreferencesStep`, and states what the step renders in each state.
 *
 * Rendered states:
 * - Five-step flow: the title, the priority choice, and a sticky Continue button.
 * - With `repairFields`: the repair mode choice above the priority choice, and the distance select
 *   below it.
 * - After a Continue with no priority: an alert summary.
 */
export interface PreferencesStepProps {
  /** Names the routes of this page. */
  routes: PreferencesStepRoutes;
  /** Supplies the three repair questions. The step renders them only when the prop is present. */
  repairFields?: RepairFields;
}

/** Lists the priority choices. Each `id` is a `DecisionPriority`. */
const PRIORITIES = [
  {
    id: 'money',
    label: 'Saving money',
    description: 'Show confirmed free choices first, then paid choices.',
  },
  {
    id: 'time',
    label: 'Saving time',
    description: 'Show options with known hours first. Unknown timing will remain clearly labeled.',
  },
];

/** Lists the repair mode choices: a free repair event and a repair shop. Each `id` is a `RepairMode`. */
const REPAIR_MODES = [
  {
    id: 'event',
    label: 'At a free repair event',
    description: 'A Fixit Clinic or repair café, free.',
  },
  {
    id: 'shop',
    label: 'At a repair shop',
    description: 'A professional repair service, paid or to confirm.',
  },
];

/**
 * Asks what matters most, saves the priority to the journey, and opens the travel step.
 *
 * @remarks
 * The component runs these steps:
 *
 * 1. Read the journey. The local priority starts as the stored priority.
 * 2. Pick the effective priority: `repairFields.priority` when the prop is present, otherwise the
 *    local priority.
 * 3. The guard effect replaces the URL with `routes.guardGoalTo` when no goal exists. With a goal and
 *    no items, it uses `routes.guardItemsTo`. Both carry the journey params.
 * 4. A priority choice clears the error summary. With `repairFields` it calls `onPriorityChange`.
 *    Otherwise it sets the local priority, saves it, and replaces the URL with the journey params.
 * 5. Continue stops with the error summary when the effective priority is absent. Otherwise it saves
 *    the priority and opens `routes.next` with the saved journey as params.
 * 6. The back link opens `routes.back` with the stored journey as params.
 *
 * With `repairFields`, the repair mode and the distance reach the journey through the page handlers.
 * Step 5 saves only the priority.
 */
export function PreferencesStep({ routes, repairFields }: PreferencesStepProps) {
  const navigate = useNavigate();
  const journey = useJourneyState();
  // Step 1: read the journey. The local priority starts as the stored priority.
  const [priority, setPriority] = useState<DecisionPriority | undefined>(journey.priority);
  const [showError, setShowError] = useState(false);

  // Step 2: the page owns the priority under the alias, so its value wins and the local one is unused.
  const effectivePriority = repairFields ? repairFields.priority : priority;

  // Step 3: the goal check comes before the items check, so one redirect fires for each effect run.
  useEffect(() => {
    if (!journey.goal)
      void navigate({
        to: routes.guardGoalTo,
        search: searchParamsFromJourney(journey),
        replace: true,
      });
    else if (journey.items.length === 0)
      void navigate({
        to: routes.guardItemsTo,
        search: searchParamsFromJourney(journey),
        replace: true,
      });
  }, [journey.goal, journey.items.length, navigate, routes.guardGoalTo, routes.guardItemsTo, journey]);

  // Step 4: a priority choice clears the error summary.
  const handlePriorityChange = (value: DecisionPriority) => {
    setShowError(false);
    if (repairFields) {
      repairFields.onPriorityChange(value);
      return;
    }
    setPriority(value);
    const next = updateJourneyState({ priority: value });
    void navigate({
      to: routes.self,
      search: searchParamsFromJourney(next),
      replace: true,
    });
  };

  // Step 5: Continue stops on an absent priority, or saves the journey and moves on.
  const continueJourney = () => {
    if (!effectivePriority) {
      setShowError(true);
      return;
    }
    const next = updateJourneyState({ priority: effectivePriority });
    void navigate({ to: routes.next, search: searchParamsFromJourney(next) });
  };

  // Step 6 sits in `onBack`. The layout wraps the title, the repair mode choice, the priority
  // choice, the distance select, and the Continue bar. The two repair parts need `repairFields`.
  return (
    <DecisionLayout
      currentStep={4}
      steps={DECISION_STEPS}
      mainClassName="decision-main--has-bar"
      onBack={() =>
        void navigate({ to: routes.back, search: searchParamsFromJourney(journey) })
      }
    >
      <p className="decision-kicker">Your priority</p>
      <h1 className="decision-title">What matters most right now?</h1>
      <p className="decision-intro">
        We only use this answer to order your list. Missing price or time data will never be treated
        as cheap or fast.
      </p>
      {showError && !effectivePriority && (
        <div className="decision-error-summary" role="alert">
          <strong>Choose what matters most to continue.</strong>
        </div>
      )}
      {repairFields && (
        <div className="decision-repair-fields">
          <p className="decision-field-label" id="repair-mode-label">
            How do you want to repair it?
          </p>
          <ChoiceCards
            ariaLabel="How do you want to repair it?"
            choices={REPAIR_MODES}
            value={repairFields.repairMode}
            onChange={(value) => repairFields.onRepairModeChange(value as RepairMode)}
          />
        </div>
      )}
      {repairFields && (
        <p className="decision-field-label" id="repair-priority-label">
          What matters most to you?
        </p>
      )}
      <ChoiceCards
        ariaLabel="Choose your priority"
        choices={PRIORITIES}
        value={effectivePriority}
        onChange={(value) => handlePriorityChange(value as DecisionPriority)}
      />
      {repairFields && (
        <div className="decision-repair-fields">
          <label className="decision-repair-distance">
            How far do you want to go?
            <select
              value={repairFields.willingDistance ?? ''}
              onChange={(event) => {
                const chosen = Number(event.target.value) || undefined;
                if (chosen !== undefined) repairFields.onWillingDistanceChange(chosen);
              }}
            >
              <option value="">Choose a distance</option>
              {WILLING_DISTANCES.map((distance) => (
                <option value={distance} key={distance}>
                  Up to {distance} {distance === 1 ? 'mile' : 'miles'}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {/* The sticky bar holds Continue, the one primary action. */}
      <StickyActionBar ariaLabel="Continue">
        <button className="decision-button" type="button" onClick={continueJourney}>
          Continue
        </button>
      </StickyActionBar>
    </DecisionLayout>
  );
}
