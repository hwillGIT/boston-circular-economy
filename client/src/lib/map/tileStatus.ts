/**
 * Tile-load outcome of the map, and the decision that derives it.
 *
 * MapLibre reports the background in events. `load` fires when the style is ready. `data` with
 * `sourceDataType` `content` fires when a vector tile arrives. `error`
 * fires when a tile, glyph, or sprite fails. `idle` fires once the tiles
 * in view have settled, either way, so `idle` alone leaves success and
 * failure open.
 *
 * The counts decide: one arrived tile gives the map a background, even
 * when other tiles failed. No arrived tile and at least one error means
 * the background is missing.
 *
 * A style that fails outright settles in the same way. The provider
 * reports `settled` once the style-error grace period has passed with no
 * style, because no tile arrives without a style.
 */

/** The outcome of the tile load: a tile arrived, no tile arrived and one errored, or neither. */
export type TileStatus = 'ready' | 'failed' | 'pending';

/**
 * Derives the tile status from the tile counts and the settled flag.
 *
 * @param args - `loaded`, `errored`, and `settled`.
 * @returns `pending` while `settled` is `false`, whatever the counts.
 *   When settled: `ready` when `loaded > 0`, then `failed` when
 *   `errored > 0`, then `pending` when both counts are 0.
 *
 * @example
 * decideTileStatus({ loaded: 3, errored: 0, settled: false }); // 'pending'
 * decideTileStatus({ loaded: 1, errored: 2, settled: true }); // 'ready'
 * decideTileStatus({ loaded: 0, errored: 1, settled: true }); // 'failed'
 * decideTileStatus({ loaded: 0, errored: 0, settled: true }); // 'pending'
 */
export function decideTileStatus(args: {
  /** Tiles that arrived. */
  loaded: number;
  /** Tiles that errored. */
  errored: number;
  /** True once the map has settled for the tiles in view. */
  settled: boolean;
}): TileStatus {
  // Step 1: the counts count only after the map settles.
  if (!args.settled) return 'pending';
  // Step 2: one arrived tile wins over any errors.
  if (args.loaded > 0) return 'ready';
  // Step 3: errors with no arrived tile mean a missing background.
  if (args.errored > 0) return 'failed';
  // Step 4: a settled map with no tile and no error has no outcome yet.
  return 'pending';
}
