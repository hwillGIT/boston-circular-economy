/**
 * Chooses how the provider page reads one listing: by the search link, by the journey, or alone.
 */

import type { Location } from '../lib/types';
import { firstIncompleteRoute, type JourneyState } from './journeyState';
import { adaptRepairOptions, adaptSearchOptions, type RepairOption } from './optionAdapter';
import { checkSearchParams, type SearchParams, type ValidSearchParams } from './searchParams';

/** Names what filters the services of a provider page. */
export type ProviderContext =
  | { kind: 'search'; params: ValidSearchParams }
  | { kind: 'journey' }
  | { kind: 'listing' };

/**
 * Picks the context of a provider page.
 *
 * @param search - The search params of the page URL. The object stays unchanged.
 * @param journey - The stored journey. The object stays unchanged.
 * @returns `search` with typed params when `search` passes `checkSearchParams`. Otherwise `journey`
 *   when `firstIncompleteRoute` finds no missing answer. Otherwise `listing`.
 *
 * @example
 * providerContext({}, { items: [], locationInput: '' }); // { kind: 'listing' }
 */
export function providerContext(search: SearchParams, journey: JourneyState): ProviderContext {
  const check = checkSearchParams(search);
  if (check.valid) return { kind: 'search', params: check.params };
  return firstIncompleteRoute(journey) === null ? { kind: 'journey' } : { kind: 'listing' };
}

/**
 * Turns one location into the option that the provider page shows.
 *
 * @param location - The provider row. It stays unchanged.
 * @param context - The result of {@link providerContext}.
 * @param journey - The stored journey, which the `journey` context reads.
 * @returns The option, or `undefined` when no service matches. `search` matches the service type
 *   and category of the link. `journey` matches the goal and items. `listing` takes the first of
 *   the `repair`, `reuse`, and `recycle` goals that has a service, with no item filter.
 *
 * @example
 * // A location with one `recycle` service.
 * adaptProvider(location, { kind: 'listing' }, journey)?.optionType; // 'Recycling option'
 */
export function adaptProvider(
  location: Location,
  context: ProviderContext,
  journey: JourneyState,
): RepairOption | undefined {
  if (context.kind === 'search') {
    const { serviceType, category } = context.params;
    return adaptSearchOptions([location], serviceType, category)[0];
  }
  if (context.kind === 'journey') return adaptRepairOptions([location], journey)[0];
  return (['repair', 'reuse', 'recycle'] as const)
    .flatMap((goal) => adaptRepairOptions([location], { goal, items: [], locationInput: '' }))
    .at(0);
}
