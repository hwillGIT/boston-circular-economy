/**
 * Renders the goal step ("What would you like to do?"), step 1 of the five
 * steps in `DECISION_STEPS`. The visitor chooses one of four goals: repair, reuse,
 * circular or recycle. The step writes the choice to the journey and to the
 * URL search parameters.
 */

import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { ChoiceCards } from './ChoiceCards';
import { DecisionLayout } from './DecisionLayout';
import { StickyActionBar } from './StickyActionBar';
import { searchParamsFromJourney } from './journeySearchParams';
import { updateJourneyState, useJourneyState, type DecisionGoal } from './journeyState';
import { DECISION_STEPS } from './steps';

/**
 * Holds the two navigation targets of {@link GoalStep}. The step renders the same
 * component in the five-step flow and in the `/decide` alias route. The route
 * pair differs between them.
 */
export interface GoalStepRoutes {
  /**
   * Names the route that renders the step. A choice navigates to this path with `replace`, so
   * the URL carries the chosen goal and the current history entry is replaced.
   */
  self: '/decision/goal' | '/decide';
  /** Names the path that Continue opens once a goal is chosen. */
  next: '/decision/items' | '/decide/service-type';
}

/**
 * Lists the four goal cards, in display order. Each `id` is a `DecisionGoal` value, which is the value the
 * journey stores. The `hint` marks the repair card.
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

/**
 * Renders the goal question and stores the chosen goal in the journey.
 *
 * @param props.routes - The `self` and `next` paths that the step navigates to.
 *
 * @remarks
 * The body runs in these steps:
 * 1. Read `navigate` and the stored journey.
 * 2. Create the state `goal`, which step 6 changes, and `showError`, which starts false.
 * 3. Define `continueJourney`, the Continue handler. Without a goal it sets `showError` and stops.
 *    With a goal it stores the goal through `updateJourneyState`. It then navigates to `routes.next`
 *    with the search parameters of the stored journey.
 * 4. Render `DecisionLayout` at step 1 of `DECISION_STEPS`. Its Back button navigates to `/`.
 * 5. Render the alert `Choose one goal to continue.` while `showError` is true and `goal` is unset.
 * 6. Render the `ChoiceCards` of the four goals. A change sets `goal`, clears `showError`, stores
 *    the goal, and navigates to `routes.self` with `replace`.
 * 7. Render the Continue button in the sticky action bar.
 *
 * @example
 * // A run of the server renderer with an empty journey:
 * // <GoalStep routes={{ self: '/decide', next: '/decide/service-type' }} />
 * // renders "Step 1 of 5: Goal", four radio inputs with the values
 * // repair, reuse, circular and recycle, no checked input, no alert, and one Continue button.
 */
export function GoalStep({ routes }: { routes: GoalStepRoutes }) {
  const navigate = useNavigate();
  const journey = useJourneyState();
  // The journey holds a goal that the URL or an earlier visit stored. `useState` reads it once, at mount.
  const [goal, setGoal] = useState<DecisionGoal | undefined>(journey.goal);
  const [showError, setShowError] = useState(false);

  // Step 3: a missing goal shows the alert of step 5. A goal moves the visitor to the next route.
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
          <strong>Choose one goal to continue.</strong>
        </div>
      )}
      <ChoiceCards
        ariaLabel="Choose your goal"
        choices={GOALS}
        value={goal}
        onChange={(value) => {
          // Step 6: the journey and the URL both take the choice, so the URL stays shareable.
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
      {/* Step 7: the primary action sits in the sticky bar, so it stays in view while the page scrolls. */}
      <StickyActionBar ariaLabel="Continue">
        <button className="decision-button" type="button" onClick={continueJourney}>
          Continue
        </button>
      </StickyActionBar>
    </DecisionLayout>
  );
}
