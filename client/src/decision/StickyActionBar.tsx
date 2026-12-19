import { useEffect, type ReactNode } from 'react';
import './StickyActionBar.css';

/**
 * Configures `StickyActionBar`, and states what the bar renders in each state.
 *
 * Rendered states:
 * - Live action: a fixed region at the bottom of the viewport that holds `children`.
 * - Disabled action: the same region with a status line above `children`, which shows `disabledReason`.
 */
export interface StickyActionBarProps {
  /** Holds the one primary action, a button or a link. It fills the width of the bar. */
  children: ReactNode;
  /** Names the bar region for assistive technology, such as `Continue`. */
  ariaLabel?: string;
  /**
   * States why the action is disabled, in plain words. The status line shows it while the value is a
   * non-empty string, and `undefined` or `''` renders no line.
   */
  disabledReason?: string;
}

/**
 * Holds the one primary action of a page in a bar fixed to the bottom of the viewport.
 *
 * @remarks
 * The bar is white with a 1px top border. Its inner row is centred, at least 72px high, and at most
 * 1066px wide. The action is at least 56px high and fills the row. The bottom padding adds the phone
 * safe-area inset. These values come from `StickyActionBar.css`.
 *
 * The component runs these steps:
 *
 * 1. On mount, add the class `has-sticky-action-bar` to the body. The stylesheet gives the global
 *    footer extra bottom padding under that class, so the footer clears the bar.
 * 2. Render the region, the status line for a non-empty `disabledReason`, and the inner row that
 *    holds `children`.
 * 3. On unmount, remove the class from the body.
 *
 * Two bars mounted together share the one class, and the first unmount removes it for both.
 * `.decision-main--has-bar` in `decision.css` pads a decision page by the bar height, the safe area,
 * and 16px, so the last content line clears the bar.
 */
export function StickyActionBar({ children, ariaLabel, disabledReason }: StickyActionBarProps) {
  // Steps 1 and 3: the effect runs once and its cleanup runs at unmount.
  useEffect(() => {
    document.body.classList.add('has-sticky-action-bar');
    return () => {
      document.body.classList.remove('has-sticky-action-bar');
    };
  }, []);

  // Step 2: render the region, the status line, and the inner row.
  return (
    <div className="sticky-action-bar" role="region" aria-label={ariaLabel}>
      {disabledReason !== undefined && disabledReason !== '' && (
        <p className="sticky-action-bar__reason" role="status">
          {disabledReason}
        </p>
      )}
      <div className="sticky-action-bar__inner">{children}</div>
    </div>
  );
}
