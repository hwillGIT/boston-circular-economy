/**
 * Defines the detents of the results sheet: the resting heights `peek`, `half` and `full`.
 *
 * Each height is measured against the map area, which is the viewport below the
 * header and the LIST / MAP switch. `peek` is a fixed 144 px. `half` is 50% of
 * the map area and `full` is 88%, each rounded to whole pixels. The 12% above
 * `full` keeps a strip of map in view. A drag release snaps to the nearest
 * detent, and the height buttons jump to a detent.
 */

/** Names a detent, from the lowest height to the highest. */
export type SheetHeight = 'peek' | 'half' | 'full';

/** Lists the detents in order from lowest to highest. `stepSheetHeight` moves along this order. */
export const SHEET_HEIGHTS: SheetHeight[] = ['peek', 'half', 'full'];

/** Sets the height of the `peek` detent in pixels: room for the grab handle, the count line and
 * the first row. */
export const SHEET_PEEK_PX = 144;

/**
 * Gives the pixel height of a detent.
 *
 * @param height - The detent.
 * @param mapAreaHeight - Scales the `half` and `full` heights, in pixels.
 * @returns `SHEET_PEEK_PX` for `peek`, whatever the map area. For `half` and
 *   `full`, 50% and 88% of `mapAreaHeight`, rounded to the nearest integer
 *   with halves rounded up. A `mapAreaHeight` of 0 gives 0 for both.
 *
 * @example
 * sheetHeightPx('peek', 700); // 144
 * sheetHeightPx('half', 700); // 350
 * sheetHeightPx('full', 700); // 616
 * sheetHeightPx('half', 501); // 251
 */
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
 * Finds the detent whose pixel height is closest to a dragged height, so a
 * drag release always lands on a real height.
 *
 * @param draggedPx - The height of the sheet at release, in pixels. Any
 *   number, including values below `peek` and above `full`.
 * @param mapAreaHeight - Scales the `half` and `full` heights, in pixels.
 * @returns The closest detent. A tie goes to the lower detent, and `NaN` gives `peek`.
 *
 * @example
 * // Detents for a map area of 700: peek 144, half 350, full 616.
 * nearestSheetHeight(150, 700); // 'peek'
 * nearestSheetHeight(300, 700); // 'half'
 * nearestSheetHeight(500, 700); // 'full'
 * nearestSheetHeight(247, 700); // 'peek' (midway between peek and half)
 * nearestSheetHeight(10000, 700); // 'full'
 */
export function nearestSheetHeight(draggedPx: number, mapAreaHeight: number): SheetHeight {
  // The search starts at the lowest detent and moves up. Only a strictly closer detent
  // replaces the current one, so a tie stays with the lower detent.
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

/**
 * Moves one detent along `SHEET_HEIGHTS`.
 *
 * @param current - The detent to move from.
 * @param direction - `up` moves toward `full`, and `down` moves toward `peek`.
 * @returns The next detent. `full` going up and `peek` going down return `current`.
 *
 * @example
 * stepSheetHeight('peek', 'up'); // 'half'
 * stepSheetHeight('full', 'up'); // 'full'
 * stepSheetHeight('half', 'down'); // 'peek'
 */
export function stepSheetHeight(current: SheetHeight, direction: 'up' | 'down'): SheetHeight {
  const index = SHEET_HEIGHTS.indexOf(current);
  const next = direction === 'up' ? index + 1 : index - 1;
  // Clamp the index to the first and last detent.
  return SHEET_HEIGHTS[Math.max(0, Math.min(SHEET_HEIGHTS.length - 1, next))];
}
