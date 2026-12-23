/**
 * @fileoverview GoalStep.tsx
 *
 * The first question: what would you like to do with it? Repair it, pass it on, find another
 * circular choice, or recycle it.
 *
 * The question appears on two pages, the full set of questions and the shorter `/decide` route.
 * Both use this one file.
 */

import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { ChoiceCards } from './ChoiceCards';
import { DecisionLayout } from './DecisionLayout';
import { StickyActionBar } from './StickyActionBar';
import { searchParamsFromJourney } from './journeySearchParams';
import { updateJourneyState, useJourneyState, type DecisionGoal } from './journeyState';
import { DECISION_STEPS } from './steps';
import { ERROR_CATALOG } from '../lib/errors/errorCatalog';

/** The two pages this question has to know about. */
export interface GoalStepRoutes {
  /** The page it is on. Picking an answer writes it into this address, so it can be shared. */
  self: '/decision/goal' | '/decide';
  /** The page that comes next. */
  next: '/decision/items' | '/decide/service-type';
}

/**
 * The four answers. Repair is marked as the recommended one, because keeping an item is usually
 * better than replacing it.
 */
const GOALS = [
  {
    id: 'repair',
    label: 'Repair it',
    description: 'Keep the item in use if a practical repair is available.',
    hint: 'Recommended starting point',
  },
  {
    id: 'reuse',
    label: 'Give it to someone else',
    description: 'Look for reuse or donation choices.',
  },
  {
    id: 'circular',
    label: 'See other circular choices',
    description: 'Explore sharing, resale, or another way to keep it useful.',
  },
  {
    id: 'recycle',
    label: 'Recycle it',
    description: 'Find responsible end-of-life guidance when repair or reuse will not work.',
  },
];

/** Draws the question and remembers the answer. */
export function GoalStep({ routes }: { routes: GoalStepRoutes }) {
  const navigate = useNavigate();
  const journey = useJourneyState();
  // Start with the answer that is already on the notepad, if there is one.
  const [goal, setGoal] = useState<DecisionGoal | undefined>(journey.goal);
  const [showError, setShowError] = useState(false);

  /** Moves on to the next question, or says that an answer is still missing. */
  const continueJourney = () => {
    if (!goal) {
      setShowError(true);
      return;
    }
    const next = updateJourneyState({ goal });
    void navigate({ to: routes.next, search: searchParamsFromJourney(next) });
  };

  return (
    <DecisionLayout
      currentStep={1}
      steps={DECISION_STEPS}
      mainClassName="decision-main--has-bar"
      onBack={() => void navigate({ to: '/' })}
    >
      <p className="decision-kicker">Start with what you need today</p>
      <h1 className="decision-title">What would you like to do?</h1>
      <p className="decision-intro">
        Repair is usually the best way to keep a useful product in use, but every goal remains
        available.
      </p>
      {showError && !goal && (
        <div className="decision-error-summary" role="alert">
          <strong>{ERROR_CATALOG.GOAL_MISSING.message}</strong>
        </div>
      )}
      <ChoiceCards
        ariaLabel="Choose your goal"
        choices={GOALS}
        value={goal}
        onChange={(value) => {
          // Write the answer on the notepad and into the address, so the address can be shared.
          const chosen = value as DecisionGoal;
          setGoal(chosen);
          setShowError(false);
          const next = updateJourneyState({ goal: chosen });
          void navigate({
            to: routes.self,
            search: searchParamsFromJourney(next),
            replace: true,
          });
        }}
      />
      {/* The bar keeps this button in view, however far someone scrolls. */}
      <StickyActionBar ariaLabel="Continue">
        <button className="decision-button" type="button" onClick={continueJourney}>
          Continue
        </button>
      </StickyActionBar>
    </DecisionLayout>
  );
}
