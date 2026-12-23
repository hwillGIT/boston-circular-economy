/**
 * @fileoverview ItemsStep.tsx
 *
 * The question about the items: what do you have with you? Visitors can add as many as they
 * like.
 *
 * Several pages share this file. Each one tells it where to go next, and some ask two extra
 * questions about the condition of the item.
 */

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
import { ERROR_CATALOG } from '../lib/errors/errorCatalog';

/** The pages this question has to know about. */
export interface ItemsStepRoutes {
  /** The page it is on. */
  self: '/decision/items' | '/decide/service-type' | '/decide/reuse' | '/decide/recycle';
  /** The page that comes next. */
  next: '/decision/recommendation' | '/decide/repair';
  /** The page before this one. */
  back: '/decision/goal' | '/decide';
  /** Where to send someone who skipped the first question. */
  guardGoalTo: '/decision/goal' | '/decide';
  /** Whether their other answers go along with them. */
  guardCarriesSearch: boolean;
}

/** The two extra questions. The page keeps the answers, and this step only shows them. */
export interface ServiceTypeFields {
  /** Whether the item still works. */
  condition?: ItemCondition;
  /** Whether the visitor wants to keep it. */
  intent?: ItemIntent;
  /** Runs when the visitor says whether it works. */
  onConditionChange: (value: ItemCondition) => void;
  /** Runs when the visitor says what they want to do with it. */
  onIntentChange: (value: ItemIntent) => void;
}

/** What this step needs from its page. */
export interface ItemsStepProps {
  /** Where it leads to and from. */
  routes: ItemsStepRoutes;
  /** The two extra questions. Leave them out, and they are not asked. */
  serviceTypeFields?: ServiceTypeFields;
  /** A sentence above the question, for visitors who skipped the first page. */
  leadIn?: string;
}

/** The answers to "Does it still work?" */
const CONDITIONS = [
  { id: 'working', label: 'Still works', description: 'The item works, or mostly works.' },
  { id: 'broken', label: 'Broken or not working', description: 'The item does not work.' },
];

/** The answers to "What do you want to do with it?" */
const INTENTS = [
  { id: 'keep', label: 'Keep using it', description: 'You want to keep the item in use.' },
  { id: 'pass-on', label: 'Pass it on', description: 'You want the item to go to someone else.' },
];

/** The kinds of items to choose from. "Other item" is there for everything else. */
const ITEM_TYPES = [
  'Television',
  'Computer or phone',
  'Clothing or textiles',
  'Tool',
  'Shoes',
  'Other item',
];

/** Draws the list of items and keeps it up to date. */
export function ItemsStep({ routes, serviceTypeFields, leadIn }: ItemsStepProps) {
  const navigate = useNavigate();
  const journey = useJourneyState();
  // Edit a copy, so half-typed words do not end up on the notepad.
  const [items, setItems] = useState<RepairItem[]>(
    journey.items.length > 0 ? journey.items : [createRepairItem()],
  );
  const [showError, setShowError] = useState(false);

  /**
   * Sends the visitor back to the first question when they have not answered it yet. This
   * happens with a link that is missing a part.
   */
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

  /**
   * Changes one item.
   *
   * Picking a kind is saved at once. Brand and model wait for the Continue button, since saving
   * on every key press would be a waste.
   */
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

  /** Adds an empty line for one more item. */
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

  /** Takes an item off the list. */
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

  /** Moves on, or points out that an item still has no kind. */
  const continueJourney = () => {
    if (items.length === 0 || items.some((item) => !item.type.trim())) {
      setShowError(true);
      return;
    }
    const next = updateJourneyState({ items });
    void navigate({ to: routes.next, search: searchParamsFromJourney(next) });
  };

  // With only one item there is nothing to remove, so that button appears from the second item
  // on.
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
          <strong>{ERROR_CATALOG.ITEM_TYPE_MISSING.message}</strong>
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
      {/* Continue is the main button. "Add an item" stays in the page above it. */}
      <StickyActionBar ariaLabel="Continue">
        <button className="decision-button" type="button" onClick={continueJourney}>
          Continue
        </button>
      </StickyActionBar>
    </DecisionLayout>
  );
}
