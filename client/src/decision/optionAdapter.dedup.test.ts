/**
 * @fileoverview optionAdapter.dedup.test.ts
 *
 * Checks that a place listed twice shows up once. Our data comes from several sources, so this
 * happens a lot.
 */

import { describe, expect, it } from 'vitest';
import type { Location } from '../lib/types';
import type { JourneyState } from './journeyState';
import { adaptRepairOptions } from './optionAdapter';


/** A visitor who wants a television repaired. */
const repairJourney: JourneyState = {
  goal: 'repair',
  items: [{ id: 'tv', type: 'Television', brand: '', model: '' }],
  priority: 'money',
  travelMode: 'transit',
  locationInput: '02122',
  willingDistance: 5,
};


/** Makes a repair shop to test with. Say what should be different, and the rest stays as it is. */
function repairLocation(overrides: Partial<Location> = {}): Location {
  return {
    id: '1',
    name: 'Neighborhood Repair',
    address: '1 Boston Street, Boston, MA',
    lat: 42.36,
    lng: -71.06,
    type: 'professional',
    activities: ['repair_paid'],
    services: [{ id: 1, location_id: '1', activity: 'repair_paid', item_category: 'electronics' }],
    ...overrides,
  };
}


/** When two listings count as the same place. */
describe('provider result identity', () => {
  it('renders one card for a repeated provider-location-action and keeps another address', () => {
    const repeatedProvider = repairLocation({
      id: '2',
      name: '  NEIGHBORHOOD REPAIR ',
      address: '1 Boston Street,  Boston, MA',
      services: [
        { id: 2, location_id: '2', activity: 'repair_paid', item_category: 'electronics' },
      ],
    });
    const distinctLocation = repairLocation({
      id: '3',
      address: '2 Boston Street, Boston, MA',
      services: [
        { id: 3, location_id: '3', activity: 'repair_paid', item_category: 'electronics' },
      ],
    });


    const options = adaptRepairOptions(
      [repairLocation(), repeatedProvider, distinctLocation],
      repairJourney,
    );


    expect(options).toHaveLength(2);
    expect(options.map((option) => option.id)).toEqual(['location-2', 'location-3']);
  });
});
