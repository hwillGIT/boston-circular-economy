/**
 * Filter chip: a toggle button that shows a label, an optional emoji and an optional count.
 *
 * The parent owns the selection: it passes `active` and reacts to `onClick`.
 */
import React from 'react';
import './CategoryChip.css';

/** Props of {@link CategoryChip}. */
export interface CategoryChipProps {
  /** Chip text. */
  label: string;
  /** Shown before the label when it is a non-empty string. */
  emoji?: string;
  /** Adds the `active` class when `true`. Defaults to `false`. */
  active?: boolean;
  /** Called on each click. */
  onClick?: () => void;
  /** Shown after the label when it is defined, so a count of 0 appears. */
  count?: number;
}

/**
 * Renders one chip.
 *
 * @returns A `button` of `type="button"`. Its class list is `category-chip`, plus `active` when
 *   `active` is `true`. The label span follows the emoji span and precedes the count span.
 */
const CategoryChip: React.FC<CategoryChipProps> = ({
  label,
  emoji,
  active = false,
  onClick,
  count,
}) => {
  return (
    <button className={`category-chip ${active ? 'active' : ''}`} onClick={onClick} type="button">
      {emoji && <span className="category-chip-emoji">{emoji}</span>}
      <span className="category-chip-label">{label}</span>
      {count !== undefined && <span className="category-chip-count">{count}</span>}
    </button>
  );
};

export default CategoryChip;
