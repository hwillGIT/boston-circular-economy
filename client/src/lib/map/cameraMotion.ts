/**
 * Camera-motion duration: the choice between an animated move and a jump.
 *
 * A move jumps (duration 0) when the user prefers reduced motion or the
 * map style has not loaded. An animated move advances on render frames.
 * MapLibre schedules a repaint only after a style loads, so an animated
 * move before the style loads waits forever. A duration of 0
 * applies synchronously, which lets a move arrive while the style is
 * unloaded, for example in the tile-failed state.
 */

/**
 * Reads the reduced-motion preference of the user at the time of the call.
 *
 * @returns `true` when the `(prefers-reduced-motion: reduce)` media query
 *   matches. `false` when it does not match, and `false` when `window` or
 *   `window.matchMedia` is missing.
 *
 * @example
 * prefersReducedMotion(); // false (no `window`)
 * // With `window.matchMedia` stubbed to return `{ matches: true }`: true
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Chooses the duration of one camera move.
 *
 * @param requestedMs - The duration of the animated move, in milliseconds.
 * @param args - `styleLoaded` and the optional `reducedMotion` override.
 * @returns `0` when reduced motion is on or `styleLoaded` is `false`.
 *   Otherwise `requestedMs`, returned as given.
 *
 * @example
 * cameraDurationMs(1500, { styleLoaded: true, reducedMotion: false }); // 1500
 * cameraDurationMs(1500, { styleLoaded: false, reducedMotion: false }); // 0
 * cameraDurationMs(1500, { styleLoaded: true, reducedMotion: true }); // 0
 */
export function cameraDurationMs(
  requestedMs: number,
  args: {
    /** True once the map style has loaded. */
    styleLoaded: boolean;
    /** Replaces the live preference of `prefersReducedMotion()`. A value of
     * `false` counts as set. Defaults to `prefersReducedMotion()`. */
    reducedMotion?: boolean;
  },
): number {
  // Step 1: take the override, or the live preference when none is set.
  const reduced = args.reducedMotion ?? prefersReducedMotion();
  // Step 2: either condition from the module header gives a jump.
  return reduced || !args.styleLoaded ? 0 : requestedMs;
}
