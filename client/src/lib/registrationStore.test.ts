import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readRegistration, saveRegistration } from './registrationStore';

const record = { id: 2, locationId: 1, name: 'Sample Visitor', contact: '617-555-0100' };
const stored = new Map<string, string>();

beforeEach(() => {
  stored.clear();
  vi.stubGlobal('window', {
    sessionStorage: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('registrationStore', () => {
  it('reads back the record that this tab saved', () => {
    saveRegistration(record);
    expect(readRegistration(2, 1)).toEqual(record);
  });

  it('gives nothing for another registration or another provider', () => {
    saveRegistration(record);
    expect(readRegistration(1, 1)).toBeUndefined();
    expect(readRegistration(2, 3)).toBeUndefined();
  });

  it('gives nothing for a damaged entry', () => {
    saveRegistration(record);
    for (const key of stored.keys()) stored.set(key, '{"name":1}');
    expect(readRegistration(2, 1)).toBeUndefined();
    for (const key of stored.keys()) stored.set(key, 'not json');
    expect(readRegistration(2, 1)).toBeUndefined();
  });

  it('keeps a failed write inside the store', () => {
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: () => null,
        setItem: () => {
          throw new Error('quota');
        },
      },
    });
    expect(() => saveRegistration(record)).not.toThrow();
  });
});
