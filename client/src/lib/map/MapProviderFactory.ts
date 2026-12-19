/**
 * Factory for map providers: a table from provider name to constructor.
 *
 * `createProvider` builds the instance for a name and checks its methods.
 * `getAvailableProviders` lists the names in the table. `maplibre` is the
 * one entry.
 */
import type { MapProvider } from './MapProviderInterface';
import { MapLibreProvider } from './MapLibreProvider';

// Lower-case provider name to a function that builds a new instance.
const PROVIDERS: Record<string, () => MapProvider> = {
  maplibre: () => new MapLibreProvider(),
};

/**
 * Builds a provider instance by name and checks its methods.
 *
 * @param name - A key of the provider table, matched in lower case.
 *   Defaults to `maplibre` when `undefined`.
 * @param _options - Unused.
 * @returns A new instance from the table entry on each call.
 * @throws Error `Map provider '<name>' is not available.` when the lower-case
 *   name is not a key of the table. The message shows `name` as given.
 * @throws Error `Provider '<name>' is missing required method '<method>'`
 *   for the first name in `requiredMethods` whose property of the instance
 *   is not a function.
 * @remarks
 * Steps:
 * 1. The name becomes lower case.
 * 2. The table lookup runs. An unknown name throws, so the caller sees the
 *    miss instead of a different provider.
 * 3. The table entry builds the instance. An error of the constructor
 *    reaches the caller.
 * 4. The instance is tested for the 12 methods in `requiredMethods`, in
 *    list order. Each must be a function.
 * 5. The instance returns.
 *
 * @example
 * // Stub run, with a stub class in the place of `MapLibreProvider`:
 * createProvider('google'); // throws Error: Map provider 'google' is not available.
 * createProvider('MapLibre'); // a provider instance
 * createProvider(); // a provider instance
 * // A stub class without `flyTo`:
 * createProvider('maplibre'); // throws Error: Provider 'maplibre' is missing required method 'flyTo'
 */
export function createProvider(name = 'maplibre', _options?: Record<string, unknown>): MapProvider {
  // Step 1: the table keys are lower case.
  const providerName = name.toLowerCase();

  // Step 2: look up the entry.
  const factory = PROVIDERS[providerName];
  if (!factory) {
    throw new Error(`Map provider '${name}' is not available.`);
  }

  // Step 3: build the instance, then step 4 tests it.
  const provider = factory();
  const requiredMethods = [
    'init',
    'destroy',
    'addMarkers',
    'clearMarkers',
    'flyTo',
    'fitBounds',
    'showRoute',
    'clearRoute',
    'highlightMarker',
    'clearHighlight',
    'onMarkerClick',
    'onClusterFocusFirst',
  ];

  for (const method of requiredMethods) {
    if (typeof (provider as any)[method] !== 'function') {
      throw new Error(`Provider '${name}' is missing required method '${method}'`);
    }
  }

  // Step 5: return the checked instance.
  return provider;
}

/**
 * Lists the provider names that `createProvider` accepts.
 *
 * @returns The keys of the provider table, in table order, as a new array
 *   on each call.
 *
 * @example
 * getAvailableProviders(); // ['maplibre']
 */
export function getAvailableProviders(): string[] {
  return Object.keys(PROVIDERS);
}
