/**
 * @fileoverview tileStatus.ts
 *
 * Works out whether the background of the map really arrived.
 *
 * The background comes in square pieces called tiles. Map software tells us about each one, but
 * never says "that is all" or "I give up". This file reads those signs.
 */

/**
 * What we can say about the background: it arrived (`ready`), it is not coming (`failed`), or
 * we cannot tell yet (`pending`).
 */
export type TileStatus = 'ready' | 'failed' | 'pending';

/**
 * Gives the verdict.
 *
 * One tile is enough to call it ready, even if others failed, because the visitor can see a
 * map. Nothing is decided until the map has gone quiet.
 */
export function decideTileStatus(args: {
  /** How many tiles arrived. */
  loaded: number;
  /** How many failed. */
  errored: number;
  /** Whether the map has stopped loading. */
  settled: boolean;
}): TileStatus {
  // The map is still busy, so wait.
  if (!args.settled) return 'pending';
  // There is something to see, so all is well.
  if (args.loaded > 0) return 'ready';
  // Only failures. The background is not coming.
  if (args.errored > 0) return 'failed';
  // Nothing arrived and nothing failed. We cannot tell yet.
  return 'pending';
}
