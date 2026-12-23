/**
 * Decides cluster activation, as pure functions of plain numbers.
 *
 * Activating a cluster button zooms to the expansion zoom of the cluster,
 * centred on it. When zooming cannot split the cluster, activation moves
 * focus to the first list entry of the cluster. The file also builds the text that a cluster button
 * shows and the label that a screen reader announces.
 */

import type { LocationId } from '../types';

/** Names the outcome of a cluster activation: zoom to a level, or focus the first list entry. */
export type ClusterActivation =
  | { action: 'zoom'; zoom: number }
  | { action: 'focus-first' };

/**
 * Decides whether activating a cluster zooms or moves focus.
 *
 * @param args - `currentZoom`, `expansionZoom`, and `maxZoom`.
 * @returns `{ action: 'focus-first' }` when `currentZoom >= maxZoom`, when
 *   `expansionZoom > maxZoom`, or when `expansionZoom <= currentZoom`.
 *   Otherwise `{ action: 'zoom', zoom: expansionZoom }`.
 * @remarks
 * An `expansionZoom` equal to `maxZoom` zooms, when `currentZoom` is lower.
 * An `expansionZoom` of `Infinity` gives `focus-first`.
 * Every comparison with `NaN` is false, so a `NaN` expansion zoom gives
 * `{ action: 'zoom', zoom: NaN }`.
 *
 * @example
 * resolveClusterActivation({ currentZoom: 10, expansionZoom: 12, maxZoom: 16 });
 * // { action: 'zoom', zoom: 12 }
 * resolveClusterActivation({ currentZoom: 16, expansionZoom: 17, maxZoom: 16 });
 * // { action: 'focus-first' }
 * resolveClusterActivation({ currentZoom: 12, expansionZoom: 12, maxZoom: 16 });
 * // { action: 'focus-first' }
 */
export function resolveClusterActivation(args: {
  /** The map's zoom when the cluster is activated. */
  currentZoom: number;
  /** The zoom at which this cluster breaks apart
   * (`getClusterExpansionZoom`). */
  expansionZoom: number;
  /** The map's maximum zoom (overzoom past the tile maxzoom). */
  maxZoom: number;
}): ClusterActivation {
  // Step 1: zooming cannot split the cluster in three cases. The map is at
  // its maximum zoom, the expansion zoom is above the maximum, or the
  // expansion zoom is not above the current zoom. Each case moves focus.
  if (
    args.currentZoom >= args.maxZoom ||
    args.expansionZoom > args.maxZoom ||
    args.expansionZoom <= args.currentZoom
  ) {
    return { action: 'focus-first' };
  }
  // Step 2: any other cluster zooms to the level where it splits.
  return { action: 'zoom', zoom: args.expansionZoom };
}

/**
 * Picks the cluster member that the list shows first.
 *
 * @param memberIds - Takes any order. A repeated id counts once. The
 *   array stays unchanged.
 * @param orderedIds - The ids in the order the list shows them. The
 *   array stays unchanged.
 * @returns The first id of `orderedIds` that is also in `memberIds`.
 *   `null` when no id matches, including when either array is empty.
 *
 * @example
 * firstMemberInListOrder([5, 3], [1, 3, 5]); // 3
 * firstMemberInListOrder([9], [1, 3, 5]); // null
 */
export function firstMemberInListOrder(
  memberIds: LocationId[],
  orderedIds: LocationId[],
): LocationId | null {
  // Step 1: index the members for constant-time lookup.
  const members = new Set(memberIds);
  // Step 2: walk the list order, so the first hit is the entry the list
  // shows first.
  for (const id of orderedIds) {
    if (members.has(id)) return id;
  }
  // Step 3: no listed id is a member.
  return null;
}

/**
 * Writes the count that a cluster button shows as text.
 *
 * @param count - The number of providers in the cluster.
 * @returns `1 provider` for 1. `<count> providers` for any other number,
 *   including 0.
 *
 * @example
 * clusterCountText(1); // '1 provider'
 * clusterCountText(12); // '12 providers'
 * clusterCountText(0); // '0 providers'
 */
export function clusterCountText(count: number): string {
  return count === 1 ? '1 provider' : `${count} providers`;
}

/**
 * Writes the announcement of a cluster button: the count and the action.
 *
 * @param count - The number of providers in the cluster.
 * @returns One sentence, `<clusterCountText(count)> in this area — press
 *   Enter to zoom in`. One function builds the whole sentence, so a later
 *   translation replaces one string.
 *
 * @example
 * clusterAriaLabel(12); // '12 providers in this area — press Enter to zoom in'
 * clusterAriaLabel(1); // '1 provider in this area — press Enter to zoom in'
 */
export function clusterAriaLabel(count: number): string {
  return `${clusterCountText(count)} in this area — press Enter to zoom in`;
}
