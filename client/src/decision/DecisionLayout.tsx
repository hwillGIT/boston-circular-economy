/**
 * @fileoverview DecisionLayout.tsx
 *
 * The frame around every page of the guided questions: a back button, a progress bar, and room
 * for the page itself.
 *
 * It also puts visitors in the right spot when a page opens. A screen reader starts at the
 * title, and someone who comes back to a long list lands where they left it.
 */

import { useEffect, useRef, type ReactNode } from 'react';
import './decision.css';


/** One step in the progress bar. */
export interface DecisionStep {
  /** Its short name in the code. */
  id: string;
  /** The name a visitor sees. */
  label: string;
}


/**
 * What the frame needs to know. The progress bar only shows up when it knows both the steps and
 * the current one.
 */
export interface DecisionLayoutProps {
  /** The page itself. */
  children: ReactNode;
  /** Which step this is. The first one is 1. */
  currentStep?: number;
  /** All the steps, in order. */
  steps?: DecisionStep[];
  /** Runs when the visitor goes back. */
  onBack?: () => void;
  /** The words on the back button. */
  backLabel?: string;
  /** An extra style for pages that need more room. */
  mainClassName?: string;
  /** Where the last page wrote down how far the visitor had scrolled. */
  restoreScrollKey?: string;
}


/** Draws the frame. */
export function DecisionLayout({
  children,
  currentStep,
  steps,
  onBack,
  backLabel = 'Back',
  mainClassName = '',
  restoreScrollKey,
}: DecisionLayoutProps) {
  const mainRef = useRef<HTMLElement>(null);
  const stepCount = steps?.length ?? 0;
  const hasProgress = currentStep !== undefined && stepCount > 0;
  const currentLabel = hasProgress ? steps?.[currentStep - 1]?.label : undefined;
  const progress = hasProgress ? Math.max(0, Math.min(100, (currentStep / stepCount) * 100)) : 0;


  /**
   * Runs once when the page opens, and puts the visitor in the right spot.
   *
   * Pages can take a moment to draw their title. So it tries again shortly after, and once more
   * when something new appears, until there is a title to go to.
   */
  useEffect(() => {
    let focusFrame = 0;
    let stabilizationTimer = 0;
    let headingObserver: MutationObserver | undefined;
    // Find out how far down the visitor was, and forget it right away. A later visit then
    // starts at the top.
    let savedY: number | null = null;
    if (restoreScrollKey) {
      try {
        const raw = window.sessionStorage.getItem(restoreScrollKey);
        const parsed = raw === null ? null : Number(raw);
        savedY = parsed !== null && Number.isFinite(parsed) ? parsed : null;
        window.sessionStorage.removeItem(restoreScrollKey);
      } catch {
        savedY = null;
      }
    }
    /** Scrolls to the right height and moves the keyboard to the title. */
    const enterPage = () => {
      window.scrollTo({ left: 0, top: savedY ?? 0, behavior: 'auto' });
      const heading = mainRef.current?.querySelector<HTMLHeadingElement>('h1');
      if (!heading) return;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      headingObserver?.disconnect();
    };
    // Wait until the page has really been drawn. Try again a moment later, since pictures and
    // fonts can still move things around.
    const routeFrame = window.requestAnimationFrame(() => {
      focusFrame = window.requestAnimationFrame(() => {
        enterPage();
        stabilizationTimer = window.setTimeout(enterPage, 120);
      });
    });


    // Some titles appear late, for example after loading. Watch for changes until there is one.
    if (mainRef.current) {
      headingObserver = new MutationObserver(enterPage);
      headingObserver.observe(mainRef.current, { childList: true, subtree: true });
    }


    // Stop everything that is still waiting when the page closes.
    return () => {
      window.cancelAnimationFrame(routeFrame);
      window.cancelAnimationFrame(focusFrame);
      window.clearTimeout(stabilizationTimer);
      headingObserver?.disconnect();
    };
  }, []);


  return (
    <div className="decision-shell">
      <div className="decision-utility">
        <div className="decision-utility__inner">
          <button className="decision-back" type="button" onClick={onBack} disabled={!onBack}>
            {backLabel}
          </button>
          <span>Repair help</span>
        </div>
      </div>
      {hasProgress && (
        <nav className="decision-progress" aria-label="Repair help progress">
          <div className="decision-progress__inner">
            <span className="decision-progress__label" id="decision-progress-label">
              Step {currentStep} of {stepCount}
              {currentLabel ? `: ${currentLabel}` : ''}
            </span>
            <div
              className="decision-progress__track"
              role="progressbar"
              aria-labelledby="decision-progress-label"
              aria-valuemin={1}
              aria-valuemax={stepCount}
              aria-valuenow={currentStep}
            >
              <div
                className="decision-progress__value"
                style={{ width: `${progress}%` }}
                aria-hidden="true"
              />
            </div>
          </div>
        </nav>
      )}
      <main ref={mainRef} className={`decision-main ${mainClassName}`.trim()}>{children}</main>
    </div>
  );
}

