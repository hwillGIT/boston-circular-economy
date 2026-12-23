/**
 * @fileoverview confirmation.test.ts
 *
 * Checks how the confirmation page reads its address.
 */

import { describe, expect, it } from 'vitest';
import { checkConfirmationParams, parseConfirmationSearchParams } from './confirmation';
import { ERROR_CATALOG } from '../lib/errors/errorCatalog';

/** What is picked out of the address. */
describe('parseConfirmationSearchParams', () => {
  it('keeps numeric ids as numbers and string ids as strings', () => {
    expect(parseConfirmationSearchParams({ registration: 3, location: 24 })).toEqual({
      registration: 3,
      location: 24,
    });
    expect(parseConfirmationSearchParams({ registration: '3', location: '24' })).toEqual({
      registration: '3',
      location: '24',
    });
  });

  it('drops non-id values', () => {
    expect(parseConfirmationSearchParams({ registration: true, location: null })).toEqual({
      registration: undefined,
      location: undefined,
    });
  });
});

/** Which addresses work, and what we say about the others. */
describe('checkConfirmationParams', () => {
  it('accepts the text provider id of the server', () => {
    expect(checkConfirmationParams({ registration: 3, location: 'dsid_ab12' })).toEqual({
      valid: true,
      params: { registrationId: 3, locationId: 'dsid_ab12' },
    });
  });

  it('accepts a provider id that the router read as a number', () => {
    expect(checkConfirmationParams({ registration: '3', location: 24 })).toEqual({
      valid: true,
      params: { registrationId: 3, locationId: '24' },
    });
  });

  it('reports a problem for a missing registration id', () => {
    const check = checkConfirmationParams({ location: 24 });
    expect(check.valid).toBe(false);
    if (!check.valid) {
      expect(check.problems).toContain(ERROR_CATALOG.LINK_REGISTRATION_WRONG);
    }
  });

  it('reports a problem for an id that is not valid', () => {
    expect(checkConfirmationParams({ registration: 'abc', location: 24 }).valid).toBe(false);
    expect(checkConfirmationParams({ registration: 0, location: 24 }).valid).toBe(false);
    expect(checkConfirmationParams({ registration: 3, location: '../feedback' }).valid).toBe(false);
  });
});

/** Whether the way back to the search survives. */
describe('parseConfirmationSearchParams with a search link', () => {
  /** An address of the search page. */
  const link = { zipcode: '02124', radius: 5, category: 'electronics', 'service-type': 'repair' };

  it('keeps the four search params', () => {
    expect(parseConfirmationSearchParams({ registration: 3, location: 24, ...link })).toEqual({
      registration: 3,
      location: 24,
      ...link,
    });
  });

  it('drops search params that the search page rejects', () => {
    const parsed = parseConfirmationSearchParams({ location: 24, zipcode: '02124' });
    expect(parsed.zipcode).toBeUndefined();
  });
});
