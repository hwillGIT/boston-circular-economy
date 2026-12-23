/**
 * @fileoverview cameraMotion.ts
 *
 * Decides whether the map glides to a new spot or jumps there.
 *
 * Gliding looks nice, but it makes some people dizzy, and they can say so in their device
 * settings. We listen.
 */

/** Says whether the visitor has asked their device for less movement. */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Gives the length of a camera move, in thousandths of a second. Zero means "jump".
 *
 * It jumps in two cases. The visitor prefers less movement, or the map is not fully loaded, in
 * which case a glide would never finish.
 */
export function cameraDurationMs(
  requestedMs: number,
  args: {
    /** Whether the map has finished loading its design. */
    styleLoaded: boolean;
    /** An answer to use instead of asking the device, which is handy in tests. */
    reducedMotion?: boolean;
  },
): number {
  // Ask the device, unless we were told what to assume.
  const reduced = args.reducedMotion ?? prefersReducedMotion();
  // Zero means "jump".
  return reduced || !args.styleLoaded ? 0 : requestedMs;
}
