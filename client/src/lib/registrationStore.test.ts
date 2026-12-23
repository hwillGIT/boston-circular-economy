import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let readRegistration: typeof import('./registrationStore').readRegistration;
let saveRegistration: typeof import('./registrationStore').saveRegistration;

// A fresh module stands for a fresh page load, which keeps the stored entries.
async function loadPage() {
  vi.resetModules();
  ({ readRegistration, saveRegistration } = await import('./registrationStore'));
}

const record = {
  id: 2,
  locationId: '1',
  name: 'Sample Visitor',
  contact: '617-555-0100',
  context: {
    kind: 'journey' as const,
    results: { goal: 'repair', items: 'electronics' },
    item: { type: 'Computer or phone', brand: 'Sony', model: 'X1' },
  },
};
const stored = new Map<string, string>();

beforeEach(async () => {
  await loadPage();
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
    expect(readRegistration(2, '1')).toEqual(record);
  });

  it('gives nothing for another registration or another provider', () => {
    saveRegistration(record);
    expect(readRegistration(1, '1')).toBeUndefined();
    expect(readRegistration(2, '3')).toBeUndefined();
  });

  it('reads back the record after a reload', async () => {
    saveRegistration(record);
    await loadPage();
    expect(readRegistration(2, '1')).toEqual(record);
  });

  it('gives nothing for a damaged entry', async () => {
    saveRegistration(record);
    await loadPage();
    for (const key of stored.keys()) stored.set(key, '{"name":1}');
    expect(readRegistration(2, '1')).toBeUndefined();
    for (const key of stored.keys()) stored.set(key, 'not json');
    expect(readRegistration(2, '1')).toBeUndefined();
  });

  it('reads back a search context after a reload', async () => {
    const context = { kind: 'search' as const, link: { zipcode: '02124', radius: 5 } };
    saveRegistration({ ...record, context });
    await loadPage();
    expect(readRegistration(2, '1')?.context).toEqual(context);
  });

  it('reads a missing or damaged context as the listing alone', async () => {
    saveRegistration(record);
    await loadPage();
    const [key] = stored.keys();
    const damaged = [
      undefined,
      null,
      { kind: 'other' },
      { kind: 'search' },
      { kind: 'journey', results: null },
      { kind: 'journey', results: {}, item: { type: 1 } },
    ];
    for (const context of damaged) {
      stored.set(key, JSON.stringify({ ...record, context }));
      expect(readRegistration(2, '1')).toEqual({ ...record, context: { kind: 'listing' } });
    }
  });

  it('reads back the record of a failed write until the page reloads', async () => {
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: () => null,
        setItem: () => {
          throw new Error('quota');
        },
      },
    });
    expect(() => saveRegistration(record)).not.toThrow();
    expect(readRegistration(2, '1')).toEqual(record);
    await loadPage();
    expect(readRegistration(2, '1')).toBeUndefined();
  });
});
