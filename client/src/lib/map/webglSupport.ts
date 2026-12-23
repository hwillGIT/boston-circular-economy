/**
 * @fileoverview webglSupport.ts
 *
 * Finds out whether this browser can draw our map at all.
 *
 * The map needs a drawing tool called WebGL2, which older phones and locked-down computers may
 * lack. Asking first lets us show a friendly note and the list, instead of a crash.
 */

/** The message that goes with that problem. */
export const WEBGL_UNAVAILABLE_MESSAGE = 'WebGL is not available in this browser.';

/** Anything we can ask for a drawing tool. Tests hand in a pretend one. */
export type WebGLCanvasLike = {
  getContext: (kind: string) => unknown;
};

/** Makes an invisible drawing surface to try things out on. There is none outside a browser. */
function defaultCreateCanvas(): WebGLCanvasLike | null {
  if (typeof document === 'undefined') return null;
  return document.createElement('canvas');
}

/**
 * Tries to start the drawing tool, and says whether it worked. Any trouble along the way counts
 * as "no".
 */
export function isWebGLAvailable(
  createCanvas: () => WebGLCanvasLike | null = defaultCreateCanvas,
): boolean {
  try {
    // Get something to draw on.
    const canvas = createCanvas();
    if (!canvas) return false;
    // Only the newer tool will do. The older one is no longer enough for our map software.
    const gl2 = canvas.getContext('webgl2');
    // Getting anything back means that it works.
    return gl2 !== null && gl2 !== undefined;
  } catch {
    // The browser refused outright, so it does not work.
    return false;
  }
}

/**
 * Says whether a map problem comes from the missing drawing tool. The page has a special note
 * for that one, because reloading will not help.
 */
export function isWebGLFailure(error: unknown): boolean {
  // The clearest sign is the name of the problem.
  if (error instanceof Error && error.name === 'GPUInitializationError') {
    return true;
  }
  // Otherwise look for "webgl" in the message.
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /webgl/i.test(message);
}
