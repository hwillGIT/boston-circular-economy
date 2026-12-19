import { useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { ChoiceCards } from './ChoiceCards';
import { DecisionLayout } from './DecisionLayout';
import { StickyActionBar } from './StickyActionBar';
import { searchParamsFromJourney } from './journeySearchParams';
import {
  createRepairItem,
  updateJourneyState,
  useJourneyState,
  type ItemCondition,
  type ItemIntent,
  type RepairItem,
} from './journeyState';
import { DECISION_STEPS } from './steps';

/**
 * One step serves the five-step flow and the alias routes, so each route is a prop.
 */
export interface ItemsStepRoutes {
  /** Names the page that renders the step. Item edits replace this URL with the journey params. */
  self: '/decision/items' | '/decide/service-type' | '/decide/reuse' | '/decide/recycle';
  /** Names the path that Continue opens, with the journey params. */
  next: '/decision/recommendation' | '/decide/repair';
  /** Names the path that the back link opens, with the journey params. */
  back: '/decision/goal' | '/decide';
  /** Sends a visitor with no goal to this path. */
  guardGoalTo: '/decision/goal' | '/decide';
  /** `true` sends the journey params to `guardGoalTo`. `false` sends a bare redirect. */
  guardCarriesSearch: boolean;
}

/**
 * Carries the condition and intent fields of the alias page. The page owns both values and passes
 * them down with their change handlers, so the step only renders them.
 */
export interface ServiceTypeFields {
  /** Selects the card of this condition. Absent leaves every card unselected. */
  condition?: ItemCondition;
  /** Selects the card of this intent. Absent leaves every card unselected. */
  intent?: ItemIntent;
  /** Receives the condition of the card the visitor picks. */
  onConditionChange: (value: ItemCondition) => void;
  /** Receives the intent of the card the visitor picks. */
  onIntentChange: (value: ItemIntent) => void;
}

/**
 * Configures `ItemsStep`, and states what the step renders in each state.
 *
 * Rendered states:
 * - Idle: the title, one editor for each item, an add button, and a sticky Continue button.
 * - With `serviceTypeFields`: two choice groups, condition and intent, above the item editors.
 * - With `leadIn`: one help line above the error summary and the editors.
 * - After a Continue with a missing item type: an alert summary, and `aria-invalid` on each select that is empty.
 */
export interface ItemsStepProps {
  /** Names the routes of this page. */
  routes: ItemsStepRoutes;
  /** Supplies the condition and intent fields. The step renders the fields only when the prop is present. */
  serviceTypeFields?: ServiceTypeFields;
  /** Names the journey the page starts, in one line above the item question. */
  leadIn?: string;
}

/** Lists the condition choices of the alias page. Each `id` is an `ItemCondition`. */
const CONDITIONS = [
  { id: 'working', label: 'Still works', description: 'The item works, or mostly works.' },
  { id: 'broken', label: 'Broken or not working', description: 'The item does not work.' },
];

/** Lists the intent choices of the alias page. Each `id` is an `ItemIntent`. */
const INTENTS = [
  { id: 'keep', label: 'Keep using it', description: 'You want to keep the item in use.' },
  { id: 'pass-on', label: 'Pass it on', description: 'You want the item to go to someone else.' },
];

/**
 * Lists the item types of the select. `itemCategory` maps each type to a category, and `Other item` maps
 * to none.
 */
const ITEM_TYPES = [
  'Television',
  'Computer or phone',
  'Clothing or textiles',
  'Tool',
  'Shoes',
  'Other item',
];

/**
 * Collects the items that the visitor wants help with and saves them to the journey.
 *
 * @remarks
 * The component runs these steps:
 *
 * 1. Read the journey. The item list starts as the stored items, or as one empty item when none is
 *    stored.
 * 2. The guard effect replaces the URL with `routes.guardGoalTo` when no goal exists. It adds the
 *    journey params when `guardCarriesSearch` is `true`.
 * 3. An item type edit, an add, or a remove saves the list and replaces the URL with the journey
 *    params. A brand or model edit changes the local list only.
 * 4. Continue checks the list. An empty list, or any item type that is blank after trimming, shows
 *    the error summary and stops.
 * 5. A valid list is saved with `updateJourneyState`, and the page opens `routes.next` with the
 *    saved journey as params.
 * 6. The back link opens `routes.back` with the stored journey as params.
 *
 * The brand and model reach the journey at step 5 or at the next step 3 save. Each save writes the
 * whole local list.
 */
export function ItemsStep({ routes, serviceTypeFields, leadIn }: ItemsStepProps) {
  const navigate = useNavigate();
  const journey = useJourneyState();
  // Step 1: the local list is the editing copy of `journey.items`.
  const [items, setItems] = useState<RepairItem[]>(
    journey.items.length > 0 ? journey.items : [createRepairItem()],
  );
  const [showError, setShowError] = useState(false);

  // Step 2: the effect re-runs when the goal, the routes, or the journey change.
  useEffect(() => {
    if (!journey.goal) {
      if (routes.guardCarriesSearch) {
        void navigate({
          to: routes.guardGoalTo,
          search: searchParamsFromJourney(journey),
          replace: true,
        });
      } else {
        void navigate({ to: routes.guardGoalTo, replace: true });
      }
    }
  }, [journey.goal, navigate, routes.guardGoalTo, routes.guardCarriesSearch, journey]);

  // Step 3, edit: the local list takes the patch at once. Only a patch with `type` is saved. The URL
  // changes for a type choice and stays still while the visitor types a brand or model.
  const updateItem = (id: string, patch: Partial<RepairItem>) => {
    const next = items.map((item) => (item.id === id ? { ...item, ...patch } : item));
    setItems(next);
    if (!('type' in patch)) return;
    const stored = updateJourneyState({ items: next });
    void navigate({
      to: routes.self,
      search: searchParamsFromJourney(stored),
      replace: true,
    });
  };

  // Step 3, add: append one empty item, save the list, and replace the URL.
  const addItem = () => {
    const next = [...items, createRepairItem()];
    setItems(next);
    const stored = updateJourneyState({ items: next });
    void navigate({
      to: routes.self,
      search: searchParamsFromJourney(stored),
      replace: true,
    });
  };

  // Step 3, remove: drop the item with that id, save the list, and replace the URL.
  const removeItem = (id: string) => {
    const next = items.filter((candidate) => candidate.id !== id);
    setItems(next);
    const stored = updateJourneyState({ items: next });
    void navigate({
      to: routes.self,
      search: searchParamsFromJourney(stored),
      replace: true,
    });
  };

  // Steps 4 and 5: the check gates the save, and the save feeds the params of the next page.
  const continueJourney = () => {
    if (items.length === 0 || items.some((item) => !item.type.trim())) {
      setShowError(true);
      return;
    }
    const next = updateJourneyState({ items });
    void navigate({ to: routes.next, search: searchParamsFromJourney(next) });
  };

  // Step 6 sits in `onBack`. The layout wraps the title, the optional fields, the item editors, the
  // add button, and the Continue bar. The remove button shows when the list holds 2 or more items.
  return (
    <DecisionLayout
      currentStep={2}
      steps={DECISION_STEPS}
      mainClassName="decision-main--has-bar"
      onBack={() =>
        void navigate({ to: routes.back, search: searchParamsFromJourney(journey) })
      }
    >
      <p className="decision-kicker">Item details</p>
      <h1 className="decision-title">What do you want help with?</h1>
      <p className="decision-intro">
        Add each item you need help with. Brand and model are optional.
      </p>
      {leadIn && <p className="decision-help">{leadIn}</p>}
      {showError && (
        <div className="decision-error-summary" role="alert">
          <strong>Choose an item type for every item.</strong>
        </div>
      )}
      {serviceTypeFields && (
        <div className="decision-service-type-fields">
          <p className="decision-field-label" id="service-type-condition-label">
            What condition is the item in?
          </p>
          <ChoiceCards
            ariaLabel="What condition is the item in?"
            choices={CONDITIONS}
            value={serviceTypeFields.condition}
            onChange={(value) =>
              serviceTypeFields.onConditionChange(value as ItemCondition)
            }
          />
          <p className="decision-field-label" id="service-type-intent-label">
            What do you want to do with it?
          </p>
          <ChoiceCards
            ariaLabel="What do you want to do with it?"
            choices={INTENTS}
            value={serviceTypeFields.intent}
            onChange={(value) => serviceTypeFields.onIntentChange(value as ItemIntent)}
          />
        </div>
      )}
      <div className="item-editor-list">
        {items.map((item, index) => (
          <fieldset className="item-editor" key={item.id}>
            <legend>Item {index + 1}</legend>
            <label>
              Item type <span aria-hidden="true">*</span>
              <select
                value={item.type}
                onChange={(event) => updateItem(item.id, { type: event.target.value })}
                aria-invalid={showError && !item.type}
              >
                <option value="">Choose an item</option>
                {ITEM_TYPES.map((type) => (
                  <option value={type} key={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>
            <div className="item-editor__optional">
              <label>
                Brand <span>Optional</span>
                <input
                  value={item.brand}
                  maxLength={60}
                  onChange={(event) => updateItem(item.id, { brand: event.target.value })}
                />
              </label>
              <label>
                Model <span>Optional</span>
                <input
                  value={item.model}
                  maxLength={60}
                  onChange={(event) => updateItem(item.id, { model: event.target.value })}
                />
              </label>
            </div>
            {items.length > 1 && (
              <button
                className="decision-text-button"
                type="button"
                onClick={() => removeItem(item.id)}
              >
                Remove item {index + 1}
              </button>
            )}
          </fieldset>
        ))}
      </div>
      <button
        className="decision-button decision-button--secondary"
        type="button"
        onClick={addItem}
      >
        Add another item
      </button>
      {/* The sticky bar holds Continue, the one primary action. Add stays above it as a secondary
          action. */}
      <StickyActionBar ariaLabel="Continue">
        <button className="decision-button" type="button" onClick={continueJourney}>
          Continue
        </button>
      </StickyActionBar>
    </DecisionLayout>
  );
}
