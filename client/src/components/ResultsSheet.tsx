/**
 * @fileoverview ResultsSheet.tsx
 *
 * The list of results on a phone, in a panel over the map. People can drag it up and down to
 * see more of the list or more of the map.
 *
 * It stops at three heights: a peek, half, and nearly full. Dragging is hard for some people,
 * so buttons and the Escape key do the same job.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  nearestSheetHeight,
  SHEET_HEIGHTS,
  sheetHeightPx,
  stepSheetHeight,
  type SheetHeight,
} from './sheetHeights';
import './ResultsSheet.css';

/** What the panel needs. */
interface ResultsSheetProps {
  /** The line at the top, such as "Showing the first 10 of 22 matching providers". */
  countText: string;
  /** Runs when the visitor presses Escape and the panel is already at its lowest. */
  onEscapeToSwitch: () => void;
  /** The list. */
  children: ReactNode;
}

/** The names of the three heights, as the buttons show them. */
const HEIGHT_LABELS: Record<SheetHeight, string> = {
  peek: 'Peek',
  half: 'Half',
  full: 'Full',
};

/** Draws the panel. */
export default function ResultsSheet({ countText, onEscapeToSwitch, children }: ResultsSheetProps) {
  const [height, setHeight] = useState<SheetHeight>('half');
  const [dragging, setDragging] = useState(false);
  const sheetRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLParagraphElement>(null);
  const dragRef = useRef<{ startY: number; startHeight: number } | null>(null);

  /**
   * Moves the keyboard to the line at the top when the panel opens, so a screen reader says how
   * many places were found.
   */
  useEffect(() => {
    const frame = requestAnimationFrame(() => countRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);

  /** How tall the map is. The three heights depend on it. */
  const mapAreaHeight = () => sheetRef.current?.parentElement?.clientHeight ?? 0;

  /** Begins a drag. Pressing a button inside the header is an ordinary press, and moves nothing. */
  const onHeaderPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    // A press on a button is meant for the button, so it does not start a drag.
    if ((event.target as HTMLElement).closest('button')) return;
    if (!sheetRef.current || !headerRef.current) return;
    dragRef.current = { startY: event.clientY, startHeight: sheetRef.current.offsetHeight };
    headerRef.current.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  /** Makes the panel follow the finger, within its lowest and highest point. */
  const onHeaderPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    // Moving the finger up makes the panel taller. On a screen, "up" means a smaller number.
    const drag = dragRef.current;
    if (!drag || !sheetRef.current) return;
    const area = mapAreaHeight();
    const next = drag.startHeight + (drag.startY - event.clientY);
    const clamped = Math.max(
      sheetHeightPx('peek', area),
      Math.min(sheetHeightPx('full', area), next),
    );
    sheetRef.current.style.height = `${clamped}px`;
  };

  /** Lets the panel settle at the nearest of the three heights. */
  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    // See how tall the panel is now, hand its height back to the stylesheet, and settle at the
    // nearest step.
    const drag = dragRef.current;
    if (!drag || !sheetRef.current) return;
    dragRef.current = null;
    setDragging(false);
    const landed = sheetRef.current.offsetHeight;
    sheetRef.current.style.height = '';
    setHeight(nearestSheetHeight(landed, mapAreaHeight()));
    if (headerRef.current?.hasPointerCapture(event.pointerId)) {
      headerRef.current.releasePointerCapture(event.pointerId);
    }
  };

  /**
   * Lowers the panel one step with Escape. From the lowest height, the keyboard goes back to
   * the page.
   */
  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    // Go down one step. From the lowest one, the page takes over.
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    if (height === 'peek') {
      onEscapeToSwitch();
    } else {
      setHeight(stepSheetHeight(height, 'down'));
    }
  };

  return (
    <section
      ref={sheetRef}
      className={`results-sheet results-sheet--${height}${dragging ? ' results-sheet--dragging' : ''}`}
      role="region"
      aria-label="Providers near you"
      data-sheet-height={height}
      onKeyDown={onKeyDown}
    >
      <div
        ref={headerRef}
        className="results-sheet__header"
        onPointerDown={onHeaderPointerDown}
        onPointerMove={onHeaderPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div className="results-sheet__handle" aria-hidden="true" />
        <div className="results-sheet__title-row">
          <p className="results-sheet__count" ref={countRef} tabIndex={-1} aria-live="polite">
            {countText}
          </p>
          <button
            type="button"
            className="results-sheet__close"
            aria-label="Collapse sheet to peek"
            onClick={() => setHeight('peek')}
          >
            ×
          </button>
        </div>
        <div className="results-sheet__heights" role="group" aria-label="Sheet height">
          {SHEET_HEIGHTS.map((option) => (
            <button
              key={option}
              type="button"
              className="results-sheet__height-button"
              aria-pressed={height === option}
              aria-label={`Sheet height: ${HEIGHT_LABELS[option]}`}
              onClick={() => setHeight(option)}
            >
              {HEIGHT_LABELS[option]}
            </button>
          ))}
        </div>
      </div>
      <div className="results-sheet__content">{children}</div>
      {height !== 'peek' && (
        <div className="results-sheet__foot">
          {height !== 'full' && (
            <button
              type="button"
              className="decision-button decision-button--secondary results-sheet__foot-button"
              onClick={() => setHeight('full')}
            >
              See all places
            </button>
          )}
          <button
            type="button"
            className="decision-button decision-button--secondary results-sheet__foot-button"
            onClick={() => setHeight('peek')}
          >
            Show less
          </button>
        </div>
      )}
    </section>
  );
}
