/**
 * @fileoverview ChoiceCards.tsx
 *
 * Shows the possible answers to one question as big cards that are easy to tap.
 *
 * Underneath, each card is an ordinary radio button or checkbox. That way the arrow keys work,
 * and a screen reader says "2 of 4", without us having to build any of it.
 */

import { useId } from 'react';
import './decision.css';

/** One card. */
export interface ChoiceCardItem {
  /** The answer it stands for. */
  id: string;
  /** The answer in big letters. */
  label: string;
  /** A sentence that explains it. */
  description?: string;
  /** A small remark, such as "Recommended". */
  hint?: string;
  /** Whether it can be picked right now. A card that cannot is shown in a paler color. */
  disabled?: boolean;
}

/** What a set of cards needs. */
export interface ChoiceCardsProps {
  /** The cards, in the order they appear. */
  choices: ChoiceCardItem[];
  /** What is picked now. The page decides this, and the cards only show it. */
  value?: string | string[];
  /**
   * Runs when the visitor picks something. It passes one answer, or the whole list when several
   * are allowed.
   */
  onChange: (value: string | string[]) => void;
  /** Whether the visitor can pick one answer (`single`) or more (`multiple`). */
  selectionMode?: 'single' | 'multiple';
  /** The question itself, for screen readers. */
  ariaLabel: string;
}

/** Draws the cards and reports what was picked. */
export function ChoiceCards({
  choices,
  value,
  onChange,
  selectionMode = 'single',
  ariaLabel,
}: ChoiceCardsProps) {
  // Treat one answer as a list with one entry, so both kinds of questions work the same way
  // below.
  const selectedValues = Array.isArray(value) ? value : value ? [value] : [];
  // Radio buttons with the same name belong together. Each question needs a name of its own.
  const groupName = useId();

  /**
   * Works out the new answer after a tap. With several answers allowed, tapping a picked card
   * lets go of it.
   */
  const selectChoice = (id: string) => {
    // One answer: the new one takes the place of the old one.
    if (selectionMode === 'single') {
      onChange(id);
      return;
    }
    // Several answers: add it, or take it out when it was already there.
    onChange(
      selectedValues.includes(id)
        ? selectedValues.filter((item) => item !== id)
        : [...selectedValues, id],
    );
  };

  // Each card is a `label`, so tapping anywhere on it picks the answer.
  return (
    <fieldset className="choice-list">
      <legend className="visually-hidden">{ariaLabel}</legend>
      {choices.map((choice) => {
        // Whether this card is picked.
        const selected = selectedValues.includes(choice.id);
        return (
          <label
            // Draws a round mark for one answer and a square one for several.
            className={`choice-card choice-card--${selectionMode} ${selected ? 'choice-card--selected' : ''}`}
            key={choice.id}
          >
            <input
              checked={selected}
              disabled={choice.disabled}
              name={groupName}
              // Tell the page about it.
              onChange={() => selectChoice(choice.id)}
              type={selectionMode === 'single' ? 'radio' : 'checkbox'}
              value={choice.id}
            />
            <span aria-hidden="true" className="choice-card__control">
              {selected && <span className="choice-card__mark" />}
            </span>
            <span>
              <span className="choice-card__title">{choice.label}</span>
              {choice.description && (
                <span className="choice-card__description">{choice.description}</span>
              )}
              {choice.hint && <span className="choice-card__hint">{choice.hint}</span>}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
