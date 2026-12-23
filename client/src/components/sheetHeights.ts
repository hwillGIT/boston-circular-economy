/**
 * @fileoverview sheetHeights.ts
 *
 * The sums behind the panel in `ResultsSheet.tsx`: how tall is each height, and which one is
 * nearest? They sit in a file of their own so we can test them without a screen.
 */

/** The three heights. */
export type SheetHeight = 'peek' | 'half' | 'full';

/** The same three as a list, from low to high. */
export const SHEET_HEIGHTS: SheetHeight[] = ['peek', 'half', 'full'];

/**
 * The lowest height in pixels. It leaves just enough room for the handle, the line with the
 * count, and the buttons.
 */
export const SHEET_PEEK_PX = 144;

/** How many pixels a height is. Half and full depend on how tall the map is. */
export function sheetHeightPx(height: SheetHeight, mapAreaHeight: number): number {
  switch (height) {
    case 'peek':
      return SHEET_PEEK_PX;
    case 'half':
      return Math.round(mapAreaHeight * 0.5);
    case 'full':
      return Math.round(mapAreaHeight * 0.88);
  }
}

/**
 * Finds the height closest to where the finger let go. Right in the middle, it picks the lower
 * one, which shows more of the map.
 */
export function nearestSheetHeight(draggedPx: number, mapAreaHeight: number): SheetHeight {
  // Begin at the lowest height and move up. A height has to be closer to win, so the lower one
  // wins a tie.
  let nearest: SheetHeight = 'peek';
  let nearestDistance = Math.abs(draggedPx - sheetHeightPx('peek', mapAreaHeight));
  for (const height of SHEET_HEIGHTS.slice(1)) {
    const distance = Math.abs(draggedPx - sheetHeightPx(height, mapAreaHeight));
    if (distance < nearestDistance) {
      nearest = height;
      nearestDistance = distance;
    }
  }
  return nearest;
}

/** Goes one height up or down, and stays put at either end. */
export function stepSheetHeight(current: SheetHeight, direction: 'up' | 'down'): SheetHeight {
  const index = SHEET_HEIGHTS.indexOf(current);
  const next = direction === 'up' ? index + 1 : index - 1;
  // Stop at the lowest and the highest.
  return SHEET_HEIGHTS[Math.max(0, Math.min(SHEET_HEIGHTS.length - 1, next))];
}
