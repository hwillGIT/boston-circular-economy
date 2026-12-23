/**
 * @fileoverview feedback.test.ts
 *
 * Checks how the feedback page reads its address, and what it takes for an email address.
 */

import { describe, expect, it } from 'vitest';
import { looksLikeEmail, parseFeedbackSearchParams } from './feedback';

/** What is picked out of the address. */
describe('parseFeedbackSearchParams', () => {
  it('keeps kind, listing id, and page', () => {
    expect(parseFeedbackSearchParams({ kind: 'provider', location: 24, page: '/explore' })).toEqual({
      kind: 'provider',
      location: 24,
      page: '/explore',
    });
    expect(parseFeedbackSearchParams({ kind: 'tool', page: '/faq' })).toEqual({
      kind: 'tool',
      location: undefined,
      page: '/faq',
    });
  });

  it('drops an unknown kind and a blank page', () => {
    expect(parseFeedbackSearchParams({ kind: 'other', location: '24', page: '  ' })).toEqual({
      kind: undefined,
      location: '24',
      page: undefined,
    });
  });

  it('drops non-id location values', () => {
    expect(parseFeedbackSearchParams({ kind: 'provider', location: true })).toEqual({
      kind: 'provider',
      location: undefined,
      page: undefined,
    });
  });
});

/** What counts as an email address. */
describe('looksLikeEmail', () => {
  it('accepts a plain address and rejects a bare name', () => {
    expect(looksLikeEmail('denise@example.org')).toBe(true);
    expect(looksLikeEmail('denise')).toBe(false);
    expect(looksLikeEmail('denise@')).toBe(false);
    expect(looksLikeEmail('@example.org')).toBe(false);
  });
});
