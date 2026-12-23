/**
 * @fileoverview resultSummary.test.ts
 *
 * Checks the sentence that says how many places were found. It must never sound as if the list
 * is complete when it is not.
 */

import { describe, expect, it } from 'vitest';
import { searchCountSentence } from './resultSummary';

/**
 * Writes the sentence for four numbers: on the screen, in the list, sent by the server, and
 * known to the server.
 */
const count = (shown: number, listed: number, loaded: number, total: number) =>
  searchCountSentence({ shown, listed, loaded, total, pageSize: 10 });

/** Every way that sentence can come out. */
describe('searchCountSentence', () => {
  it('counts the listed providers, not the listing rows', () => {
    expect(count(96, 96, 100, 100)).toBe('Showing all 96 matching providers.');
    expect(count(10, 96, 100, 100)).toBe('Showing the first 10 of 96 matching providers.');
  });

  it('names the listing rows when the response holds part of them', () => {
    expect(count(96, 96, 100, 130)).toBe(
      'Showing all 96 providers from the first 100 of 130 matching listings.',
    );
    expect(count(10, 96, 100, 130)).toBe(
      'Showing the first 10 of 96 providers from the first 100 of 130 matching listings.',
    );
    expect(count(3, 3, 100, 130)).toBe(
      'Showing all 3 providers from the first 100 of 130 matching listings.',
    );
  });

  it('says nothing for a complete list of one page, or an empty list', () => {
    expect(count(8, 8, 8, 8)).toBe('');
    expect(count(0, 0, 100, 130)).toBe('');
  });
});
