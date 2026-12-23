/**
 * @fileoverview zipCentroids.ts
 *
 * Finds the middle of a ZIP code, so we can say how far away a place is.
 *
 * Think of asking for directions. You ask the neighbor who knows the block best, then someone
 * with a map of the whole state, and only then do you guess from the shops you can see. Each of
 * them is a small class here that answers the same question. A new source is one more class, and
 * no page has to change for it.
 */

/** A spot on the map, in degrees. */
export interface Point {
  lat: number;
  lon: number;
}

/**
 * Anyone who can tell where a ZIP code is.
 *
 * It answers with a promise, so a source may look something up first. `null` means "I do not
 * know this one", and lets the next source try.
 */
export interface ZipCentroidResolver {
  resolve(zipCode: string): Promise<Point | null>;
}

/** Asks several sources, one after the other, and takes the first answer. */
export class CompositeZipCentroidResolver implements ZipCentroidResolver {
  /** The sources, in the order they are asked. */
  private readonly resolvers: readonly ZipCentroidResolver[];

  /** Takes the sources. Put the one you trust most at the front. */
  constructor(resolvers: readonly ZipCentroidResolver[]) {
    this.resolvers = resolvers;
  }

  /** Goes down the list until someone knows the ZIP code. */
  async resolve(zipCode: string): Promise<Point | null> {
    for (const resolver of this.resolvers) {
      const point = await resolver.resolve(zipCode);
      if (point) return point;
    }
    return null;
  }
}

/**
 * The middle of the neighborhoods in and next to Boston, placed where people live.
 *
 * The official middle of a ZIP code can be a strange spot. For East Boston it is the airport. So
 * these were chosen by hand, and we ask here first.
 */
const NEIGHBORHOOD_CENTERS: Readonly<Record<string, Point>> = {
  '02108': { lat: 42.3584, lon: -71.0636 }, // Beacon Hill
  '02114': { lat: 42.3614, lon: -71.0681 }, // West End
  '02115': { lat: 42.3426, lon: -71.0928 }, // Fenway
  '02116': { lat: 42.3499, lon: -71.0766 }, // Back Bay
  '02118': { lat: 42.3388, lon: -71.0724 }, // South End
  '02119': { lat: 42.3238, lon: -71.0846 }, // Roxbury
  '02120': { lat: 42.3318, lon: -71.0968 }, // Mission Hill
  '02121': { lat: 42.3056, lon: -71.0841 }, // Dorchester, Grove Hall
  '02122': { lat: 42.2994, lon: -71.0562 }, // Dorchester, Fields Corner
  '02124': { lat: 42.2847, lon: -71.0715 }, // Dorchester, Codman Square
  '02125': { lat: 42.3142, lon: -71.0558 }, // Dorchester, Uphams Corner
  '02126': { lat: 42.2738, lon: -71.0933 }, // Mattapan
  '02127': { lat: 42.3358, lon: -71.0389 }, // South Boston
  '02128': { lat: 42.3712, lon: -71.0285 }, // East Boston
  '02129': { lat: 42.3782, lon: -71.0602 }, // Charlestown
  '02130': { lat: 42.3097, lon: -71.1151 }, // Jamaica Plain
  '02131': { lat: 42.2844, lon: -71.1272 }, // Roslindale
  '02132': { lat: 42.2794, lon: -71.1583 }, // West Roxbury
  '02134': { lat: 42.3539, lon: -71.1337 }, // Allston
  '02135': { lat: 42.3493, lon: -71.1506 }, // Brighton
  '02136': { lat: 42.2554, lon: -71.1245 }, // Hyde Park
  '02139': { lat: 42.3656, lon: -71.104 }, // Cambridge
  '02143': { lat: 42.3812, lon: -71.0995 }, // Somerville
  '02145': { lat: 42.391, lon: -71.087 }, // East Somerville
};

/** Knows the neighborhoods in and next to Boston. */
export class BostonZipCentroidResolver implements ZipCentroidResolver {
  /** Looks in the list above. */
  async resolve(zipCode: string): Promise<Point | null> {
    return NEIGHBORHOOD_CENTERS[zipCode] ?? null;
  }
}

/**
 * Knows the other ZIP codes in Massachusetts, from the United States Census Bureau.
 *
 * The list is only downloaded when someone needs it, so a visitor from Boston never waits for it.
 */
export class MassachusettsZipCentroidResolver implements ZipCentroidResolver {
  /** Looks in the Census list. Without a connection it does not know, and the next source tries. */
  async resolve(zipCode: string): Promise<Point | null> {
    try {
      const { default: centers } = await import('./massachusettsZipCenters.json');
      const found = (centers as Record<string, number[]>)[zipCode];
      return found ? { lat: found[0], lon: found[1] } : null;
    } catch {
      return null;
    }
  }
}

/** What we need to know about a place to help find a ZIP code. */
type ListedPlace = Point & { postcode?: string | null };

/**
 * Guesses the middle of a ZIP code from the places listed in it.
 *
 * With one shop, the middle is that shop, which can be more than a mile off. It is still better
 * than nothing for a ZIP code that is only used for mail, since those are on no map.
 */
export class ListingZipCentroidResolver implements ZipCentroidResolver {
  /** Every place we list. */
  private readonly places: readonly ListedPlace[];

  /** Takes the places to guess from. */
  constructor(places: readonly ListedPlace[]) {
    this.places = places;
  }

  /** Averages the spots of the places in this ZIP code. */
  async resolve(zipCode: string): Promise<Point | null> {
    const inZip = this.places.filter((place) => place.postcode?.startsWith(zipCode));
    if (inZip.length === 0) return null;
    /** Averages one of the two numbers. */
    const mean = (key: keyof Point) => inZip.reduce((sum, place) => sum + place[key], 0) / inZip.length;
    return { lat: mean('lat'), lon: mean('lon') };
  }
}
