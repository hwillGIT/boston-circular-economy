/**
 * @fileoverview cameraMotion.test.ts
 *
 * Checks when the map glides and when it jumps. People who get dizzy from movement must never
 * see it glide.
 *
 * The device setting is passed in here, so no browser is needed.
 */

import { describe, expect, it } from 'vitest';
import { cameraDurationMs } from './cameraMotion';

/** How long a move takes in each case. */
describe('cameraDurationMs', () => {
  it('jumps when the user prefers reduced motion, even with the style loaded', () => {
    expect(cameraDurationMs(500, { styleLoaded: true, reducedMotion: true })).toBe(0);
    expect(cameraDurationMs(1500, { styleLoaded: true, reducedMotion: true })).toBe(0);
  });

  it('jumps while the style has not loaded, even without reduced motion', () => {
    expect(cameraDurationMs(500, { styleLoaded: false, reducedMotion: false })).toBe(0);
  });

  it('animates only with the style loaded and no reduced-motion preference', () => {
    expect(cameraDurationMs(500, { styleLoaded: true, reducedMotion: false })).toBe(500);
  });
});
