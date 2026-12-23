/**
 * @fileoverview clusterActivation.ts
 *
 * When many places sit close together, the map shows one button with a number, such as "12
 * providers". This file decides what happens when a visitor presses it.
 */

import type { LocationId } from '../types';

/**
 * The two things that can happen: move closer until the group splits up, or go to the first
 * place in the list.
 */
export type ClusterActivation =
  | { action: 'zoom'; zoom: number }
  | { action: 'focus-first' };

/**
 * Picks between those two.
 *
 * Moving closer is what people expect. Some places share one building, though, and no amount of
 * zooming will separate them. The list can still tell them apart, so we go there.
 */
export function resolveClusterActivation(args: {
  /** How close the map is right now. */
  currentZoom: number;
  /** How close it has to be before this group splits up. */
  expansionZoom: number;
  /** The closest the map can get. */
  maxZoom: number;
}): ClusterActivation {
  // Moving closer would not help: we are at the limit already, the group needs more than the
  // limit, or it will not split up any further.
  if (
    args.currentZoom >= args.maxZoom ||
    args.expansionZoom > args.maxZoom ||
    args.expansionZoom <= args.currentZoom
  ) {
    return { action: 'focus-first' };
  }
  // Move just close enough for the group to split up.
  return { action: 'zoom', zoom: args.expansionZoom };
}

/** Finds which place in a group comes first in the list, or nothing when none of them is listed. */
export function firstMemberInListOrder(
  memberIds: LocationId[],
  orderedIds: LocationId[],
): LocationId | null {
  // Looking something up in a set is quick, even in a big group.
  const members = new Set(memberIds);
  // Go through the list from the top. The first match is the one we want.
  for (const id of orderedIds) {
    if (members.has(id)) return id;
  }
  // None of them is in the list.
  return null;
}

/** Writes the number on the button, with the right ending: "1 provider", "12 providers". */
export function clusterCountText(count: number): string {
  return count === 1 ? '1 provider' : `${count} providers`;
}

/** Writes what a screen reader says for the button, including what pressing it does. */
export function clusterAriaLabel(count: number): string {
  return `${clusterCountText(count)} in this area — press Enter to zoom in`;
}
