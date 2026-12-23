/**
 * @fileoverview CategoryChip.tsx
 *
 * A small rounded button that turns a filter on and off.
 */

import React from 'react';
import './CategoryChip.css';

/** What the button needs. */
export interface CategoryChipProps {
  /** Its words. */
  label: string;
  /** A small picture in front of them. */
  emoji?: string;
  /** Whether the filter is on. */
  active?: boolean;
  /** Runs when it is pressed. */
  onClick?: () => void;
  /** How many places the filter would show. */
  count?: number;
}

/** Draws the button. */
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

/** Lets other files use the button. */
export default CategoryChip;
