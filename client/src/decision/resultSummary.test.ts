import { describe, expect, it } from 'vitest';
import { searchCountSentence } from './resultSummary';

const count = (shown: number, listed: number, loaded: number, total: number) =>
  searchCountSentence({ shown, listed, loaded, total, pageSize: 10 });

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
