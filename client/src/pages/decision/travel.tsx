/**
 * @fileoverview travel.tsx
 *
 * The last step of the questions: where are you, how do you get around, and how far would you
 * go?
 */

import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import {
  ChoiceCards,
  DecisionLayout,
  StickyActionBar,
  hydrateJourneyFromSearch,
  isValidLocationInput,
  parseDecisionSearchParams,
  searchParamsFromJourney,
  updateJourneyState,
  useJourneyState,
  type TravelMode,
} from '../../decision';
import { DECISION_STEPS } from '../../decision/steps';
import { ERROR_CATALOG } from '../../lib/errors/errorCatalog';

/**
 * Puts this page at `/decision/travel`. Answers in the address go onto the notepad before the
 * page opens.
 */
export const Route = createFileRoute('/decision/travel')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    hydrateJourneyFromSearch(search);
  },
  component: TravelPage,
});

/** The ways of getting around. */
const TRAVEL_MODES = [
  { id: 'walk', label: 'Walk', description: 'I prefer options reachable on foot.' },
  { id: 'transit', label: 'Public transit', description: 'I can use the MBTA.' },
  { id: 'bike', label: 'Bike', description: 'I can travel by bicycle.' },
  { id: 'drive', label: 'Drive', description: 'I can travel by car.' },
];

/** Asks the three questions. After this one comes the list of places. */
function TravelPage() {
  const navigate = useNavigate();
  // Start with what the notepad has. A shared link has filled it in by now.
  const journey = useJourneyState();
  const [travelMode, setTravelMode] = useState<TravelMode | undefined>(journey.travelMode);
  const [locationInput, setLocationInput] = useState(journey.locationInput);
  const [willingDistance, setWillingDistance] = useState<number | undefined>(
    journey.willingDistance,
  );
  const [showError, setShowError] = useState(false);

  /** Sends the visitor back to the first question that has no answer yet. */
  useEffect(() => {
    if (!journey.goal)
      void navigate({ to: '/decision/goal', search: searchParamsFromJourney(journey), replace: true });
    else if (journey.items.length === 0)
      void navigate({ to: '/decision/items', search: searchParamsFromJourney(journey), replace: true });
    else if (!journey.priority)
      void navigate({
        to: '/decision/preferences',
        search: searchParamsFromJourney(journey),
        replace: true,
      });
  }, [journey.goal, journey.items.length, journey.priority, navigate]);

  /**
   * Saves one answer and writes it into the address. The Back button still goes to the previous
   * question, however often an answer changes.
   */
  const syncTravel = (patch: {
    travelMode?: TravelMode;
    locationInput?: string;
    willingDistance?: number;
  }) => {
    const next = updateJourneyState(patch);
    void navigate({
      to: '/decision/travel',
      search: searchParamsFromJourney(next),
      replace: true,
    });
  };

  // Also used to mark the box when the visitor pressed the button too early.
  const locationIsValid = isValidLocationInput(locationInput);
  /** Shows the places, or says which answer is still missing. */
  const continueJourney = () => {
    // Say what is missing, and stay here.
    if (!travelMode || !locationIsValid || !willingDistance) {
      setShowError(true);
      return;
    }
    const next = updateJourneyState({
      travelMode,
      locationInput: locationInput.trim(),
      willingDistance,
    });
    // The results page reads the whole notepad. The answers travel in the address as well, so
    // the visitor can share it.
    void navigate({ to: '/results', search: searchParamsFromJourney(next) });
  };

  // This is step five of five.
  return (
    <DecisionLayout
      currentStep={5}
      steps={DECISION_STEPS}
      mainClassName="decision-main--has-bar"
      onBack={() =>
        void navigate({ to: '/decision/preferences', search: searchParamsFromJourney(journey) })
      }
    >
      <p className="decision-kicker">Travel preferences</p>
      <h1 className="decision-title">How far can you travel?</h1>
      <p className="decision-intro">
        These answers help present practical options. This preview does not calculate exact
        distance, so it will say when distance is unknown.
      </p>
      {showError && (
        <div className="decision-error-summary" role="alert">
          <strong>{ERROR_CATALOG.TRAVEL_ANSWERS_MISSING.message}</strong>
          <ul>
            {!travelMode && <li>{ERROR_CATALOG.TRAVEL_MODE_MISSING.message}</li>}
            {!locationIsValid && <li>{ERROR_CATALOG.TRAVEL_START_WRONG.message}</li>}
            {!willingDistance && <li>{ERROR_CATALOG.TRAVEL_DISTANCE_MISSING.message}</li>}
          </ul>
        </div>
      )}
      <section className="travel-section" aria-labelledby="travel-mode-heading">
        <h2 id="travel-mode-heading">Travel mode</h2>
        <ChoiceCards
          ariaLabel="Choose a travel mode"
          choices={TRAVEL_MODES}
          value={travelMode}
          onChange={(value) => {
            const chosen = value as TravelMode;
            setTravelMode(chosen);
            setShowError(false);
            syncTravel({ travelMode: chosen });
          }}
        />
      </section>
      <div className="travel-fields">
        <label>
          Boston ZIP code or city
          <input
            value={locationInput}
            onChange={(event) => {
              setLocationInput(event.target.value);
              syncTravel({ locationInput: event.target.value });
            }}
            aria-describedby="location-help"
            aria-invalid={showError && !locationIsValid}
            placeholder="For example, 02124 or Dorchester"
          />
        </label>
        <p id="location-help" className="decision-field-help">
          We ask only for a ZIP code or city—not your street address or precise device location.
          We save a ZIP code without your name, to count which areas use this tool.
        </p>
        <label>
          Willing distance
          <select
            value={willingDistance ?? ''}
            onChange={(event) => {
              const chosen = Number(event.target.value) || undefined;
              setWillingDistance(chosen);
              if (chosen !== undefined) syncTravel({ willingDistance: chosen });
            }}
            aria-invalid={showError && !willingDistance}
          >
            <option value="">Choose a distance</option>
            <option value="1">Up to 1 mile</option>
            <option value="3">Up to 3 miles</option>
            <option value="5">Up to 5 miles</option>
            <option value="10">Up to 10 miles</option>
            <option value="20">Up to 20 miles</option>
          </select>
        </label>
      </div>
      {/* The bar keeps this button in view, however far someone scrolls. */}
      <StickyActionBar ariaLabel="Show my options">
        <button className="decision-button" type="button" onClick={continueJourney}>
          Show my options
        </button>
      </StickyActionBar>
    </DecisionLayout>
  );
}
