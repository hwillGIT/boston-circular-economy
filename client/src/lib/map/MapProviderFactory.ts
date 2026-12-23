/**
 * @fileoverview MapProviderFactory.ts
 *
 * Builds the map software that someone asks for by name. There is one kind today, MapLibre. A
 * second would be one more line in the table below.
 */

import type { MapProvider } from './MapProviderInterface';
import { MapLibreProvider } from './MapLibreProvider';

/** The names we know, and how to build each one. */
const PROVIDERS: Record<string, () => MapProvider> = {
  maplibre: () => new MapLibreProvider(),
};

/**
 * Builds a map by name, and checks that it has every button the remote control needs.
 *
 * Checking here means a half-finished map fails right away with a clear message, instead of
 * later, in front of a visitor, when someone first presses the missing button.
 */
export function createProvider(name = 'maplibre', _options?: Record<string, unknown>): MapProvider {
  // "MapLibre" and "maplibre" are the same to us.
  const providerName = name.toLowerCase();

  // Do we know this one?
  const factory = PROVIDERS[providerName];
  if (!factory) {
    throw new Error(`Map provider '${name}' is not available.`);
  }

  // Build it, then check that nothing is missing.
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

  // It can do everything we need.
  return provider;
}

/** Lists the names we know. */
export function getAvailableProviders(): string[] {
  return Object.keys(PROVIDERS);
}
