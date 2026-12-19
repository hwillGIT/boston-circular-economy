/**
 * Detects WebGL for the map: a probe before the engine loads, and a test
 * that classifies an error as a WebGL failure.
 *
 * MapLibre v6 requires WebGL2. WebGL1 support is gone, and the `Map`
 * constructor throws a `GPUInitializationError` when no WebGL2 context
 * can be created. The probe therefore counts only a WebGL2 context as
 * available. The probe runs before the engine loads, so only a browser
 * with WebGL loads the engine.
 */

/** Holds the message of the error that `MapLibreProvider.init` throws when the probe fails. */
export const WEBGL_UNAVAILABLE_MESSAGE = 'WebGL is not available in this browser.';

/** Sets the smallest canvas shape that the probe reads. The parameter of
 * `isWebGLAvailable` takes a stand-in canvas of this shape. */
export type WebGLCanvasLike = {
  getContext: (kind: string) => unknown;
};

// The canvas of the document, or `null` when no `document` exists.
function defaultCreateCanvas(): WebGLCanvasLike | null {
  if (typeof document === 'undefined') return null;
  return document.createElement('canvas');
}

/**
 * Tests whether the browser can create a WebGL2 context.
 *
 * @param createCanvas - Builds the canvas to probe. Defaults to a new
 *   `canvas` element of the document, or `null` when no `document` exists.
 * @returns `true` when `getContext('webgl2')` returns a value other than
 *   `null` or `undefined`. `false` when the canvas is `null`, when the
 *   context is `null` or `undefined`, and when `createCanvas` or
 *   `getContext` throws.
 * @remarks
 * The probe asks for `webgl2` only. A browser with WebGL1 gives `false`.
 *
 * @example
 * isWebGLAvailable(() => ({ getContext: (kind) => (kind === 'webgl2' ? {} : null) })); // true
 * isWebGLAvailable(() => ({ getContext: (kind) => (kind === 'webgl' ? {} : null) })); // false
 * isWebGLAvailable(() => null); // false
 * isWebGLAvailable(); // false (no `document`)
 */
export function isWebGLAvailable(
  createCanvas: () => WebGLCanvasLike | null = defaultCreateCanvas,
): boolean {
  try {
    // Step 1: build the canvas. A missing canvas ends the probe.
    const canvas = createCanvas();
    if (!canvas) return false;
    // Step 2: ask for WebGL2 only, because v6 has no WebGL1 fallback.
    const gl2 = canvas.getContext('webgl2');
    // Step 3: any context object counts. `null` and `undefined` give `false`.
    return gl2 !== null && gl2 !== undefined;
  } catch {
    // A throw while building the canvas or asking for the context means
    // that no usable context exists.
    return false;
  }
}

/**
 * Tests whether an error is a WebGL failure.
 *
 * The error comes from the `Map` constructor, or from `MapLibreProvider.init`
 * when the probe of `isWebGLAvailable` fails and it throws
 * `WEBGL_UNAVAILABLE_MESSAGE`. The result separates a browser that cannot show the
 * map from any other map failure, so each gets its own words.
 *
 * @param error - Any thrown value.
 * @returns `true` when `error` is an `Error` named `GPUInitializationError`,
 *   or when its message contains `webgl` in any letter case. A value that
 *   is not an `Error` is converted with `String`, and `null` and
 *   `undefined` become an empty string. Any other error gives `false`.
 * @remarks
 * The v6 constructor throws `GPUInitializationError` with the message
 * "WebGL2 is required to display this map…". The name check survives a
 * change of the message wording.
 *
 * @example
 * isWebGLFailure(new Error('Failed: WebGL2 missing')); // true
 * isWebGLFailure('no WEBGL here'); // true
 * isWebGLFailure(new Error('network down')); // false
 * isWebGLFailure(null); // false
 */
export function isWebGLFailure(error: unknown): boolean {
  // Step 1: the name of the constructor error decides first.
  if (error instanceof Error && error.name === 'GPUInitializationError') {
    return true;
  }
  // Step 2: any other value falls back to its message text.
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /webgl/i.test(message);
}
