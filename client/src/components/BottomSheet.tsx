/**
 * Modal bottom sheet: a dialog card fixed to the bottom edge, over a scrim.
 *
 * The sheet closes from three places: the Escape key, a click on the scrim and
 * the X button. Focus moves to the title when the sheet opens and returns to
 * the element that held focus before. Tab and Shift+Tab cycle among the focusable
 * elements inside the sheet while it is open. The stylesheet caps the card at
 * 60vh and draws the grab handle.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import './BottomSheet.css';

/** Props of {@link BottomSheet}. */
interface BottomSheetProps {
  /** Sheet title, shown at the top. It is also the dialog label and the text of the X button label. */
  title: string;
  /** Called by the Escape key, a scrim click and the X button. The parent unmounts the sheet. */
  onClose: () => void;
  /** The sheet body, rendered in the scrolling content area under the title. */
  children: ReactNode;
}

/**
 * Renders the sheet with its title, the X button and `children`.
 *
 * @remarks
 * The mount effect runs these steps:
 * 1. It stores the element that holds focus as the opener, then focuses the title.
 * 2. It adds one `keydown` listener on `document`. Escape stops propagation and calls
 *    `onClose`. Tab on the last visible focusable element moves focus to the first.
 *    Shift+Tab on the first moves it to the last.
 * 3. Its cleanup removes the listener and focuses the opener.
 *
 * The effect depends on `onClose`, so a new `onClose` function runs the cleanup and
 * the steps again.
 */
export default function BottomSheet({ title, onClose, children }: BottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const openerRef = useRef<Element | null>(null);

  useEffect(() => {
    // Step 1: the opener is the element focused before the title takes focus.
    openerRef.current = document.activeElement;
    titleRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !sheetRef.current) return;
      // Step 2, Tab branch: the focusable set is read on each keypress. Elements
      // with no client rects, such as hidden ones, drop out of the cycle.
      const focusable = [...sheetRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )].filter((el) => el.getClientRects().length > 0);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      // Step 3: focus returns to the opener stored in step 1.
      if (openerRef.current instanceof HTMLElement) openerRef.current.focus();
    };
  }, [onClose]);

  // A click on the scrim closes the sheet. The card stops propagation, so a click
  // inside the card stays inside it.
  return (
    <div className="bottom-sheet-scrim" onClick={onClose}>
      <div
        ref={sheetRef}
        className="bottom-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bottom-sheet__handle" aria-hidden="true" />
        <div className="bottom-sheet__header">
          <h2 ref={titleRef} tabIndex={-1} className="bottom-sheet__title">
            {title}
          </h2>
          <button
            type="button"
            className="bottom-sheet__close"
            aria-label={`Close ${title}`}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="bottom-sheet__content">{children}</div>
      </div>
    </div>
  );
}
