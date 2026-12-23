/**
 * @fileoverview ViewSwitch.tsx
 *
 * Two buttons to switch between the list and the map on a phone, where both do not fit next to
 * each other.
 */

import { useRef } from 'react';
import './ViewSwitch.css';

/** The two views. */
export type ResultsView = 'list' | 'map';

/** What the buttons need. */
interface ViewSwitchProps {
  /** The view that is showing. */
  view: ResultsView;
  /** Runs when the visitor picks the other one. */
  onChange: (view: ResultsView) => void;
  /** Hands the page the button of the current view, so the keyboard can be sent back to it. */
  checkedButtonRef?: (el: HTMLButtonElement | null) => void;
}

/**
 * Draws the two buttons. They behave like radio buttons, since exactly one of them is always
 * on.
 */
export default function ViewSwitch({ view, onChange, checkedButtonRef }: ViewSwitchProps) {
  const listRef = useRef<HTMLButtonElement | null>(null);
  const mapRef = useRef<HTMLButtonElement | null>(null);

  /** Switches with the left and right arrow keys, and takes the keyboard along. */
  const onKeyDown = (event: React.KeyboardEvent) => {
    // Only the left and right arrows switch. Other keys do what they always do.
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next = view === 'list' ? 'map' : 'list';
    onChange(next);
    // Wait until the new view is drawn, and move the keyboard to its button.
    requestAnimationFrame(() => {
      (next === 'list' ? listRef.current : mapRef.current)?.focus();
    });
  };

  /** Keeps track of both buttons, and tells the page which one is on. */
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
