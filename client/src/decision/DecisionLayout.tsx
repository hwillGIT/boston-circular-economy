/**
 * The page shell of the decision flow.
 *
 * It renders a utility bar with a back button, an optional step-progress bar,
 * and a `main` region that holds the page content. On mount it scrolls the
 * window and moves focus to the page heading. A route change then starts at
 * the heading or at a saved scroll position.
 */

import { useEffect, useRef, type ReactNode } from 'react';
import './decision.css';


/** One step of the flow. */
export interface DecisionStep {
  /** The key of the step, such as `'goal'` or `'items'`. */
  id: string;
  /** The name that the progress text shows, such as `'Goal'`. */
  label: string;
}


/**
 * The props of {@link DecisionLayout}.
 *
 * The progress bar shows when `currentStep` is set and `steps` holds at least
 * one step. Its text reads `Step N of M`, with `: label` added when
 * `steps[N - 1]` exists. Its width is N of M as a percentage, from 0 to 100.
 * `aria-valuenow` holds N as given, so `0` and a number above M show as given.
 */
export interface DecisionLayoutProps {
  /** The page content, rendered inside `main`. */
  children: ReactNode;
  /** The number of the current step, counted from 1. */
  currentStep?: number;
  /** The steps in order. Their count is M in `Step N of M`. */
  steps?: DecisionStep[];
  /** The click handler of the back button. The button is disabled without it. */
  onBack?: () => void;
  /** The text of the back button. Defaults to `'Back'`. */
  backLabel?: string;
  /** Class names that follow `decision-main` on the `main` element, such as `decision-main--wide`. */
  mainClassName?: string;
  /**
   * A `sessionStorage` key that holds a scroll Y, as text. The layout reads
   * the key once, at mount, scrolls the window to that Y, and removes the
   * key. A page writes the key before it navigates away, so the return lands
   * at the same place. `results.tsx` writes `results-scroll-y` this way.
   */
  restoreScrollKey?: string;
}


/**
 * Renders the shell of one decision page.
 *
 * @param props - See {@link DecisionLayoutProps}.
 * @returns The `decision-shell` element: the utility bar, the progress bar
 *   when its props are set, and `main` around `children`.
 * @remarks The mount runs these steps in order, once. The mount reads
 *   `restoreScrollKey` once, so a later change of the prop reaches none of
 *   them.
 *   1. Read the saved Y. When `restoreScrollKey` is set, the layout reads the
 *      key from `sessionStorage` and then removes it. A value that `Number`
 *      reads as a finite number, including `0` for `''` and a negative number,
 *      is the scroll Y. A key that is absent or reads as `NaN` gives the top.
 *      A throw from `getItem` or `removeItem` gives the top, and a throw from
 *      `removeItem` leaves the key in storage.
 *   2. Define `enterPage`. It scrolls the window to the saved Y, or to the top.
 *      It then gives the first `h1` of `main` `tabIndex` -1 and focus, without
 *      a scroll.
 *   3. Schedule `enterPage` after two animation frames, and again 120 ms later.
 *   4. Observe `main`. `enterPage` runs when a node is added to or removed
 *      from `main`, until an `h1` has focus.
 *
 *   An unmount cancels the frames, the timer, and the observer.
 *
 * @example
 * <DecisionLayout currentStep={2} steps={DECISION_STEPS}>
 *   <h1>Items</h1>
 * </DecisionLayout>
 * // The progress text is 'Step 2 of 5: Items', the bar is 40% wide, and
 * // aria-valuenow is 2. The h1 has tabIndex -1 and focus after two frames.
 * // With the key 'results-scroll-y' holding '500' and the prop
 * // restoreScrollKey="results-scroll-y", the window scrolls to
 * // { left: 0, top: 500, behavior: 'auto' } at the second frame and again at
 * // 120 ms, and the key is removed.
 */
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


  useEffect(() => {
    let focusFrame = 0;
    let stabilizationTimer = 0;
    let headingObserver: MutationObserver | undefined;
    // Mount step 1: read the saved scroll Y once, then clear the key. The
    // 120 ms run of step 3 reads the value from this closure, and a later
    // fresh visit starts at the top. The key stays in storage through the
    // unmount, which is the trip to the detail page, so the return finds it.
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
    // Mount step 2: define the entry action. It scrolls to the saved Y of
    // step 1, then focuses the first `h1` without a scroll, so the focus call
    // keeps the position that `scrollTo` set. Focus on the heading stops the
    // observer of step 4.
    const enterPage = () => {
      window.scrollTo({ left: 0, top: savedY ?? 0, behavior: 'auto' });
      const heading = mainRef.current?.querySelector<HTMLHeadingElement>('h1');
      if (!heading) return;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      headingObserver?.disconnect();
    };
    // Mount step 3: run the entry action after two animation frames, and once
    // more 120 ms later.
    const routeFrame = window.requestAnimationFrame(() => {
      focusFrame = window.requestAnimationFrame(() => {
        enterPage();
        stabilizationTimer = window.setTimeout(enterPage, 120);
      });
    });


    // Mount step 4: run the entry action again when a node is added to or
    // removed from `main`, so a heading that renders after mount gets focus.
    if (mainRef.current) {
      headingObserver = new MutationObserver(enterPage);
      headingObserver.observe(mainRef.current, { childList: true, subtree: true });
    }


    // Unmount: cancel what steps 3 and 4 started.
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

