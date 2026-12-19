/**
 * Renders selectable cards for one decision question. Each choice renders as a `label` card inside a
 * `fieldset`: a radio input when one choice is allowed, a checkbox input when several are.
 *
 * `decision.css` makes each native input 1 pixel and transparent through `.choice-card > input`.
 * The input keeps focus, and the card draws the focus outline with `:has(input:focus-visible)`.
 * A decorative control span draws the visible circle or square. The parent owns the selection
 * and passes it back through `value`.
 */

import { useId } from 'react';
import './decision.css';

/** Describes one card of a {@link ChoiceCards} list. */
export interface ChoiceCardItem {
  /** Identifies the choice. It is the input `value`, the React key, and the entry that `value` and `onChange` carry. */
  id: string;
  /** Titles the card, in the title span. */
  label: string;
  /**
   * Explains the choice in one sentence under the title, in body text. It renders when truthy.
   * `GoalStep` and the travel step give each choice one sentence that explains it.
   */
  description?: string;
  /**
   * Adds a short note under the description, in smaller muted text. It renders when truthy.
   * A hint marks a choice, as `GoalStep` marks the recommended goal. A description explains a choice.
   */
  hint?: string;
  /** Disables the input of the card. The card shows at 60 percent opacity and a click sends no `onChange`. */
  disabled?: boolean;
}

export interface ChoiceCardsProps {
  /** Lists the cards, rendered in array order. */
  choices: ChoiceCardItem[];
  /**
   * Holds the selected `id`, or a list of selected `id` values. The component reads it as a list.
   * An array stays, a non-empty string becomes a one-item list, and an absent or empty value becomes an empty list.
   * The `checked` state of each input follows this prop, so the shown selection is the one the parent passes back.
   */
  value?: string | string[];
  /**
   * Fires once for each change of an input. A click on the checked radio is no change.
   * In `single` mode it receives the chosen `id` as a string.
   * In `multiple` mode it receives a new array: the `id` goes at the end when absent and leaves the list
   * when present. The other ids keep their order.
   */
  onChange: (value: string | string[]) => void;
  /**
   * `single` renders radio inputs. `multiple` renders checkbox inputs and a square control.
   * Defaults to `single`.
   */
  selectionMode?: 'single' | 'multiple';
  /** Names the `fieldset`, as the text of its visually hidden `legend`. */
  ariaLabel: string;
}

/**
 * Renders the cards of one question and reports each change of selection through `onChange`.
 *
 * @remarks
 * The body runs in these steps:
 * 1. Read `value` as a list, `selectedValues`.
 * 2. Create `groupName`, the shared `name` of the inputs.
 * 3. Define `selectChoice`, which turns a changed `id` into an `onChange` call from `selectedValues`.
 * 4. Render the `fieldset` and its `legend`.
 * 5. Render one card for each choice, with the state from step 1 and the handler from step 3.
 *
 * @example
 * // Inputs: choices Alpha (a), Beta (b) and Gamma (c, disabled), a visitor click on Alpha.
 * // single, value 'b':          onChange('a')
 * // multiple, value ['a', 'b']: onChange(['b'])
 * // multiple, value ['b']:      onChange(['b', 'a'])
 * <ChoiceCards
 *   ariaLabel="Pick one"
 *   choices={[
 *     { id: 'a', label: 'Alpha' },
 *     { id: 'b', label: 'Beta' },
 *     { id: 'c', label: 'Gamma', disabled: true },
 *   ]}
 *   value="b"
 *   onChange={(next) => setPick(next)}
 * />
 */
export function ChoiceCards({
  choices,
  value,
  onChange,
  selectionMode = 'single',
  ariaLabel,
}: ChoiceCardsProps) {
  // Step 1: read `value` as a list, so steps 3 and 5 test membership in one way for both modes.
  // An empty string is falsy and gives an empty list.
  const selectedValues = Array.isArray(value) ? value : value ? [value] : [];
  // Step 2: `useId` gives each render of the component its own name. One name puts the radios of
  // step 5 in one browser radio group, which allows one checked radio.
  const groupName = useId();

  // Step 3: the handler that step 5 attaches to every input.
  const selectChoice = (id: string) => {
    // Single mode hands the parent the chosen id, which replaces the selection.
    if (selectionMode === 'single') {
      onChange(id);
      return;
    }
    // Multiple mode toggles the id in the list from step 1 and hands the parent a new list.
    // An added id goes last. A removed id leaves the order of the others as it was.
    onChange(
      selectedValues.includes(id)
        ? selectedValues.filter((item) => item !== id)
        : [...selectedValues, id],
    );
  };

  // Steps 4 and 5: the `legend` names the group for assistive technology. Each card is a `label`,
  // so a click anywhere on the card reaches its input. The control span fills the 28 pixel
  // column of the card, and the text span fills the flexible column.
  return (
    <fieldset className="choice-list">
      <legend className="visually-hidden">{ariaLabel}</legend>
      {choices.map((choice) => {
        // Step 5a: derive the card state from the list of step 1. The state sets the selected
        // class below and the `checked` attribute of the input. The card follows the prop.
        const selected = selectedValues.includes(choice.id);
        return (
          <label
            // The mode class selects the round or square control in `decision.css`.
            className={`choice-card choice-card--${selectionMode} ${selected ? 'choice-card--selected' : ''}`}
            key={choice.id}
          >
            <input
              checked={selected}
              disabled={choice.disabled}
              name={groupName}
              // The change event hands the id to the handler of step 3.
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
