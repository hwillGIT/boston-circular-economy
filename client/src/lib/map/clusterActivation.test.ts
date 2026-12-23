/**
 * @fileoverview clusterActivation.test.ts
 *
 * Checks what happens when someone presses a group of places on the map. It should always do
 * something useful, even when the group cannot be spread out.
 */

import { describe, expect, it } from 'vitest';
import {
  clusterAriaLabel,
  clusterCountText,
  firstMemberInListOrder,
  resolveClusterActivation,
} from './clusterActivation';

/** Moving closer, or going to the list. */
describe('resolveClusterActivation', () => {
  it('zooms to the expansion zoom when the cluster can expand', () => {
    expect(
      resolveClusterActivation({ currentZoom: 11, expansionZoom: 13, maxZoom: 16 }),
    ).toEqual({ action: 'zoom', zoom: 13 });
  });

  it('focuses the first list entry at the maximum zoom', () => {
    expect(
      resolveClusterActivation({ currentZoom: 16, expansionZoom: 17, maxZoom: 16 }),
    ).toEqual({ action: 'focus-first' });
  });

  it('focuses the first list entry when the expansion zoom is past the maximum', () => {
    expect(
      resolveClusterActivation({ currentZoom: 14, expansionZoom: 17, maxZoom: 16 }),
    ).toEqual({ action: 'focus-first' });
  });

  it('focuses the first list entry when the cluster would not expand by zooming', () => {
    expect(
      resolveClusterActivation({ currentZoom: 13, expansionZoom: 13, maxZoom: 16 }),
    ).toEqual({ action: 'focus-first' });
  });
});

/** Which place in the group comes first. */
describe('firstMemberInListOrder', () => {
  it('returns the member earliest in the list, not in leaf order', () => {
    expect(firstMemberInListOrder(['9', '4', '7'], ['1', '4', '7', '9'])).toBe('4');
  });

  it('returns null when no member is in the list', () => {
    expect(firstMemberInListOrder(['9', '4'], ['1', '2', '3'])).toBe(null);
  });
});

/** The number on the button. */
describe('clusterCountText', () => {
  it('says "12 providers" for a cluster', () => {
    expect(clusterCountText(12)).toBe('12 providers');
  });

  it('says "1 provider" in the singular', () => {
    expect(clusterCountText(1)).toBe('1 provider');
  });
});

/** What a screen reader says for the button. */
describe('clusterAriaLabel', () => {
  it('announces the count and the action as one sentence', () => {
    expect(clusterAriaLabel(12)).toBe('12 providers in this area — press Enter to zoom in');
  });

  it('says "1 provider" in the singular', () => {
    expect(clusterAriaLabel(1)).toBe('1 provider in this area — press Enter to zoom in');
  });
});
