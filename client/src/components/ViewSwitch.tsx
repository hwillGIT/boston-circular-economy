/**
 * The LIST / MAP switch: a radio group of two buttons that chooses the results view.
 *
 * Only the checked button is in the Tab order, so Tab reaches the switch once. The left and right
 * arrow keys move the choice to the other button. The stylesheet gives each button a minimum
 * height of 56px.
 */
import { useRef } from 'react';
import './ViewSwitch.css';

export type ResultsView = 'list' | 'map';

/** Props of {@link ViewSwitch}. */
interface ViewSwitchProps {
  /** The checked view. */
  view: ResultsView;
  /** Called with `list` or `map` when a button is clicked or an arrow key moves the choice. */
  onChange: (view: ResultsView) => void;
  /**
   * Receives the element of the checked button each time React attaches its ref, and `null` when
   * the ref detaches. A page uses it to return focus to the switch.
   */
  checkedButtonRef?: (el: HTMLButtonElement | null) => void;
}

/**
 * Renders the radio group.
 *
 * @returns A `div` with `role="radiogroup"` that holds the `List` button and then the `Map` button.
 *   Each button has `role="radio"`. The button of `view` has `aria-checked` set and `tabIndex` 0.
 *   The other button has `tabIndex` -1.
 */
export default function ViewSwitch({ view, onChange, checkedButtonRef }: ViewSwitchProps) {
  const listRef = useRef<HTMLButtonElement | null>(null);
  const mapRef = useRef<HTMLButtonElement | null>(null);

  const onKeyDown = (event: React.KeyboardEvent) => {
    // Arrow steps: 1. take the left and right arrows, 2. cancel the default key action,
    // 3. pick the view that is not checked, 4. report it, 5. move focus to its button.
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next = view === 'list' ? 'map' : 'list';
    onChange(next);
    // Step 5 runs on the next animation frame. Focus follows the choice, so the next Tab
    // leaves from the new view.
    requestAnimationFrame(() => {
      (next === 'list' ? listRef.current : mapRef.current)?.focus();
    });
  };

  // The ref callback keeps the two local refs current for the arrow focus step. It also reports
  // the button of the checked view to `checkedButtonRef`.
  const setRef =
    (which: ResultsView) =>
    (el: HTMLButtonElement | null): void => {
      if (which === 'list') listRef.current = el;
      else mapRef.current = el;
      if (which === view) checkedButtonRef?.(el);
    };

  return (
    <div
      className="view-switch"
      role="radiogroup"
      aria-label="Results view"
      onKeyDown={onKeyDown}
    >
      <button
        ref={setRef('list')}
        type="button"
        role="radio"
        aria-checked={view === 'list'}
        tabIndex={view === 'list' ? 0 : -1}
        className="view-switch__button"
        onClick={() => onChange('list')}
      >
        List
      </button>
      <button
        ref={setRef('map')}
        type="button"
        role="radio"
        aria-checked={view === 'map'}
        tabIndex={view === 'map' ? 0 : -1}
        className="view-switch__button"
        onClick={() => onChange('map')}
      >
        Map
      </button>
    </div>
  );
}
