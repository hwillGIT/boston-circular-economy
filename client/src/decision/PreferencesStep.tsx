/**
 * @fileoverview PreferencesStep.tsx
 *
 * The question about what matters most: saving money or saving time. The answer decides which
 * places come first in the list.
 *
 * The shorter repair route asks two more things here: where to have it repaired, and how far to
 * go.
 */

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
import { ERROR_CATALOG } from '../lib/errors/errorCatalog';

/** The pages this question has to know about. */
export interface PreferencesStepRoutes {
  /** The page it is on. */
  self: '/decision/preferences' | '/decide/repair';
  /** The page that comes next. */
  next: '/decision/travel';
  /** The page before this one. */
  back: '/decision/recommendation' | '/decide/service-type';
  /** Where to send someone who has no goal yet. */
  guardGoalTo: '/decision/goal' | '/decide';
  /** Where to send someone who has no items yet. */
  guardItemsTo: '/decision/items' | '/decide/service-type';
}

/**
 * The questions of the shorter route. The page keeps the answers, and this step only shows
 * them.
 */
export interface RepairFields {
  /** A free event or a paid shop. */
  repairMode?: RepairMode;
  /** Runs when the visitor picks one of those. */
  onRepairModeChange: (value: RepairMode) => void;
  /** What matters most. */
  priority?: DecisionPriority;
  /** Runs when the visitor picks what matters most. */
  onPriorityChange: (value: DecisionPriority) => void;
  /** How many miles the visitor would go. */
  willingDistance?: number;
  /** Runs when the visitor picks a distance. */
  onWillingDistanceChange: (value: number) => void;
}

/** What this step needs from its page. */
export interface PreferencesStepProps {
  /** Where it leads to and from. */
  routes: PreferencesStepRoutes;
  /** The questions of the shorter route. Leave them out, and only money or time is asked. */
  repairFields?: RepairFields;
}

/** The two answers about what matters most, with what each one does to the list. */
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

/** The two kinds of places that repair things. */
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

/** Draws the questions and remembers the answers. */
export function PreferencesStep({ routes, repairFields }: PreferencesStepProps) {
  const navigate = useNavigate();
  const journey = useJourneyState();
  // Start with the answer that is already on the notepad, if there is one.
  const [priority, setPriority] = useState<DecisionPriority | undefined>(journey.priority);
  const [showError, setShowError] = useState(false);

  // On the shorter route the page keeps this answer. Everywhere else it is kept here.
  const effectivePriority = repairFields ? repairFields.priority : priority;

  /**
   * Sends the visitor back when an earlier answer is missing. The goal comes first and the
   * items second, so they are never sent to two pages at once.
   */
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

  /** Remembers what matters most, and takes away the "please choose" message. */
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

  /** Moves on, or asks the visitor to choose first. */
  const continueJourney = () => {
    if (!effectivePriority) {
      setShowError(true);
      return;
    }
    const next = updateJourneyState({ priority: effectivePriority });
    void navigate({ to: routes.next, search: searchParamsFromJourney(next) });
  };

  // The questions about the repair place and the distance only show on the shorter route.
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
          <strong>{ERROR_CATALOG.PRIORITY_MISSING.message}</strong>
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
      {/* The bar keeps this button in view, however far someone scrolls. */}
      <StickyActionBar ariaLabel="Continue">
        <button className="decision-button" type="button" onClick={continueJourney}>
          Continue
        </button>
      </StickyActionBar>
    </DecisionLayout>
  );
}
