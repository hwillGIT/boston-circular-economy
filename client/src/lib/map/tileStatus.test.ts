/**
 * @fileoverview tileStatus.test.ts
 *
 * Checks when we say that the background of the map did not arrive. Too early, and we scare
 * people with a slow connection. Too late, and they stare at a gray square.
 */

import { describe, expect, it } from 'vitest';
import { decideTileStatus } from './tileStatus';

/** The verdict for each mix of pieces that arrived and pieces that failed. */
describe('tile-load outcome (S4.8)', () => {
  it('is pending before the map settles', () => {
    expect(decideTileStatus({ loaded: 0, errored: 0, settled: false })).toBe('pending');
    expect(decideTileStatus({ loaded: 2, errored: 1, settled: false })).toBe('pending');
  });

  it('is ready when at least one tile arrived, even if others failed', () => {
    expect(decideTileStatus({ loaded: 1, errored: 0, settled: true })).toBe('ready');
    expect(decideTileStatus({ loaded: 3, errored: 5, settled: true })).toBe('ready');
  });

  it('is failed when tiles errored and none arrived', () => {
    expect(decideTileStatus({ loaded: 0, errored: 1, settled: true })).toBe('failed');
    expect(decideTileStatus({ loaded: 0, errored: 12, settled: true })).toBe('failed');
  });

  it('stays pending when the map settles with no tile traffic at all', () => {
    expect(decideTileStatus({ loaded: 0, errored: 0, settled: true })).toBe('pending');
  });

  // A failure during the first moments says nothing yet. The map has not had a fair chance to
  // show itself.
  it('is pending on errors that arrive before the map settles', () => {
    expect(decideTileStatus({ loaded: 0, errored: 4, settled: false })).toBe('pending');
  });

  it('is ready when the map settles with tiles loaded and no errors', () => {
    expect(decideTileStatus({ loaded: 6, errored: 0, settled: true })).toBe('ready');
  });
});
