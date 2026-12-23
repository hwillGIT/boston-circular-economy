/**
 * @fileoverview BottomSheet.tsx
 *
 * A panel that slides up from the bottom of a phone screen and asks for the visitor's full
 * attention.
 */

import { useEffect, useRef, type ReactNode } from 'react';
import './BottomSheet.css';

/** What the panel needs. */
interface BottomSheetProps {
  /** Its title. A screen reader says this first. */
  title: string;
  /** Runs when the visitor closes it. */
  onClose: () => void;
  /** What is inside. */
  children: ReactNode;
}

/**
 * Draws the panel.
 *
 * While it is open, the Tab key goes around inside the panel. The page behind it is covered, so
 * nobody should end up there by accident.
 */
export default function BottomSheet({ title, onClose, children }: BottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const openerRef = useRef<Element | null>(null);

  /** Moves the keyboard into the panel when it opens, and back to where it was when it closes. */
  useEffect(() => {
    // Remember where the keyboard was, so we can send it back later.
    openerRef.current = document.activeElement;
    titleRef.current?.focus();
    /** Closes the panel with Escape, and keeps Tab inside it. */
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !sheetRef.current) return;
      // Look up what can be reached with Tab each time, because the panel may have changed.
      // Hidden things are left out.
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
      // Send the keyboard back to where it came from.
      if (openerRef.current instanceof HTMLElement) openerRef.current.focus();
    };
  }, [onClose]);

  // A click on the dark area behind the panel closes it. A click inside does not.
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
