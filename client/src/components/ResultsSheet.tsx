/**
 * Results sheet: the result list drawn over the map in the MAP view.
 *
 * The sheet rests at one of three detents from `sheetHeights`: `peek`, `half` and `full`. A drag on the
 * header, the Peek / Half / Full buttons, the foot buttons, the X button and the Escape key
 * change the detent. The list is the answer to the search, so the X button collapses the
 * sheet to `peek`.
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

/** Props of {@link ResultsSheet}. */
interface ResultsSheetProps {
  /** The count line, for example "Showing the first 10 of 22 matching providers". It takes focus when the sheet mounts. */
  countText: string;
  /** Called by the Escape key while the sheet is at `peek`. The page moves focus to the LIST / MAP switch. */
  onEscapeToSwitch: () => void;
  /** The result list, rendered in the scrolling content area under the header. */
  children: ReactNode;
}

/** Button text of each detent. */
const HEIGHT_LABELS: Record<SheetHeight, string> = {
  peek: 'Peek',
  half: 'Half',
  full: 'Full',
};

/**
 * Renders the sheet. The initial detent is `half`.
 *
 * @remarks
 * Tab moves through the sheet and the rest of the page in document order, so keyboard users reach the
 * map markers. The three height buttons reach every detent without a pointer. The two foot buttons
 * sit at the end of the list: `See all places` sets `full`, and `Show less` sets `peek`. At `half`
 * both render, at `full` only `Show less` renders, and at `peek` neither renders.
 *
 * A drag runs these steps:
 * 1. Pointer down on the header, outside any button, stores the start position and the sheet
 *    height. It also captures the pointer.
 * 2. Each pointer move sets the inline sheet height to the start height plus the upward pointer
 *    travel. The height stays between the `peek` height and the `full` height.
 * 3. Pointer up or cancel clears the inline height and sets the detent that
 *    `nearestSheetHeight` picks for the height at release.
 */
export default function ResultsSheet({ countText, onEscapeToSwitch, children }: ResultsSheetProps) {
  const [height, setHeight] = useState<SheetHeight>('half');
  const [dragging, setDragging] = useState(false);
  const sheetRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLParagraphElement>(null);
  const dragRef = useRef<{ startY: number; startHeight: number } | null>(null);

  // Mount: focus moves to the count line, the heading of the list, on the next animation
  // frame. The cleanup cancels the frame request when the sheet unmounts first.
  useEffect(() => {
    const frame = requestAnimationFrame(() => countRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);

  // The map area is the parent element of the sheet. The detent heights derive from it.
  const mapAreaHeight = () => sheetRef.current?.parentElement?.clientHeight ?? 0;

  const onHeaderPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    // Drag step 1: a drag starts from the handle or the empty header space. A press on a
    // button belongs to the button.
    if ((event.target as HTMLElement).closest('button')) return;
    if (!sheetRef.current || !headerRef.current) return;
    dragRef.current = { startY: event.clientY, startHeight: sheetRef.current.offsetHeight };
    headerRef.current.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const onHeaderPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    // Drag step 2: dragging up raises the sheet, so the height grows as `clientY` falls.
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

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    // Drag step 3: read the height reached, clear the inline height so the detent class
    // applies again, then snap to the nearest detent.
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

  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    // Escape steps down one detent. At `peek` it hands focus to the page through `onEscapeToSwitch`.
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
