/**
 * @fileoverview repair-form.test.ts
 *
 * Checks the repair form: how it reads its address, what it fills in for the visitor, and what
 * ends up on the note for the volunteer.
 */

import { describe, expect, it } from 'vitest';
import {
  buildRepairNote,
  checkRepairFormParams,
  parseRepairFormSearchParams,
  splitRegistrationContact,
  splitRegistrationName,
} from './repair-form';
import { ERROR_CATALOG } from '../lib/errors/errorCatalog';

/** What is picked out of the address. */
describe('parseRepairFormSearchParams', () => {
  it('keeps numeric ids as numbers and string ids as strings', () => {
    expect(parseRepairFormSearchParams({ registration: 3, location: 24 })).toEqual({
      registration: 3,
      location: 24,
    });
    expect(parseRepairFormSearchParams({ registration: '3', location: '24' })).toEqual({
      registration: '3',
      location: '24',
    });
  });

  it('drops non-id values', () => {
    expect(parseRepairFormSearchParams({ registration: true, location: null })).toEqual({
      registration: undefined,
      location: undefined,
    });
  });
});

/** Which addresses work, and what we say about the others. */
describe('checkRepairFormParams', () => {
  it('accepts both ids', () => {
    expect(checkRepairFormParams({ registration: 3, location: 'dsid_ab12' })).toEqual({
      valid: true,
      params: { registrationId: 3, locationId: 'dsid_ab12' },
    });
  });

  it('accepts a missing registration id — the form starts blank', () => {
    expect(checkRepairFormParams({ location: 24 })).toEqual({
      valid: true,
      params: { registrationId: undefined, locationId: '24' },
    });
  });

  it('reports a problem for a missing provider id', () => {
    const check = checkRepairFormParams({ registration: 3 });
    expect(check.valid).toBe(false);
    if (!check.valid) {
      expect(check.problems).toContain(ERROR_CATALOG.LINK_PROVIDER_WRONG);
    }
  });

  it('reports a problem for a non-numeric registration id', () => {
    const check = checkRepairFormParams({ registration: 'abc', location: 24 });
    expect(check.valid).toBe(false);
    if (!check.valid) {
      expect(check.problems).toContain(ERROR_CATALOG.LINK_REGISTRATION_WRONG);
    }
  });
});

/** Turning a full name into a first and a last name. */
describe('splitRegistrationName', () => {
  it('splits on the first space', () => {
    expect(splitRegistrationName('Denise Carter')).toEqual({
      firstName: 'Denise',
      lastName: 'Carter',
    });
  });

  it('keeps a single name as the first name', () => {
    expect(splitRegistrationName('Denise')).toEqual({ firstName: 'Denise', lastName: '' });
  });
});

/** Telling an email address from a phone number. */
describe('splitRegistrationContact', () => {
  it('treats a contact with @ as an email', () => {
    expect(splitRegistrationContact('denise@example.org')).toEqual({
      email: 'denise@example.org',
      phone: '',
    });
  });

  it('treats a contact without @ as a phone number', () => {
    expect(splitRegistrationContact('617-555-0100')).toEqual({ email: '', phone: '617-555-0100' });
  });
});

/** What the note says. */
describe('buildRepairNote', () => {
  /** A visitor with a broken jacket. She is made up. */
  const base = {
    provider: 'Oak Hill Cleaners & Tailors',
    item: 'Jacket',
    problem: 'Broken zipper',
    firstName: 'Denise',
    lastName: 'Carter',
    email: '',
    phone: '617-555-0100',
  };

  it('names the provider, item, problem, name, and phone', () => {
    const note = buildRepairNote(base);
    expect(note).toContain('Repair note — Oak Hill Cleaners & Tailors');
    expect(note).toContain('Item: Jacket');
    expect(note).toContain('What is wrong: Broken zipper');
    expect(note).toContain('Name: Denise Carter');
    expect(note).toContain('Phone: 617-555-0100');
    expect(note).toContain('Bring this note with you to Oak Hill Cleaners & Tailors.');
  });

  it('includes the optional answers only when given', () => {
    const full = buildRepairNote({
      ...base,
      tried: 'yes',
      triedDetail: 'Sewed it once',
      brand: "Levi's",
      model: 'Trucker',
      year: "I don't know",
      email: 'denise@example.org',
    });
    expect(full).toContain('Tried to fix it before: Yes — Sewed it once');
    expect(full).toContain("Brand: Levi's");
    expect(full).toContain('Model: Trucker');
    expect(full).toContain("Year bought: I don't know");
    expect(full).toContain('Email: denise@example.org');

    const plain = buildRepairNote({ ...base, tried: 'no' });
    expect(plain).toContain('Tried to fix it before: No');
    expect(plain).not.toContain('Brand:');
    expect(plain).not.toContain('Model:');
    expect(plain).not.toContain('Year bought:');
    expect(plain).not.toContain('Email:');
  });
});

/** Whether the way back to the search survives. */
describe('parseRepairFormSearchParams with a search link', () => {
  /** An address of the search page. */
  const link = { zipcode: '02124', radius: 5, category: 'electronics', 'service-type': 'repair' };

  it('keeps the four search params', () => {
    expect(parseRepairFormSearchParams({ registration: 3, location: 24, ...link })).toEqual({
      registration: 3,
      location: 24,
      ...link,
    });
  });

  it('drops search params that the search page rejects', () => {
    const parsed = parseRepairFormSearchParams({ location: 24, zipcode: '02124' });
    expect(parsed.zipcode).toBeUndefined();
  });
});
