/**
 * @fileoverview webglSupport.test.ts
 *
 * Checks how we notice that a browser cannot draw maps. The tests run without a browser, so
 * they use a pretend drawing surface.
 */

import { describe, expect, it } from 'vitest';
import {
  isWebGLAvailable,
  isWebGLFailure,
  WEBGL_UNAVAILABLE_MESSAGE,
  type WebGLCanvasLike,
} from './webglSupport';

/** Makes a pretend drawing surface that offers only the tools we name. */
function fakeCanvas(contexts: Record<string, unknown>): WebGLCanvasLike {
  return {
    getContext: (kind: string) => (kind in contexts ? contexts[kind] : null),
  };
}

/** Which browsers pass. */
describe('isWebGLAvailable', () => {
  it('is available when a WebGL2 context exists', () => {
    expect(isWebGLAvailable(() => fakeCanvas({ webgl2: {} }))).toBe(true);
  });

  it('is unavailable when only a WebGL1 context exists — v6 requires WebGL2, no WebGL1 fallback', () => {
    expect(isWebGLAvailable(() => fakeCanvas({ webgl: {} }))).toBe(false);
    expect(isWebGLAvailable(() => fakeCanvas({ 'experimental-webgl': {} }))).toBe(
      false,
    );
  });

  it('is unavailable only when neither context exists — no-WebGL-at-all', () => {
    expect(isWebGLAvailable(() => fakeCanvas({}))).toBe(false);
    expect(isWebGLAvailable(() => null)).toBe(false);
  });

  it('is unavailable when context creation throws', () => {
    expect(
      isWebGLAvailable(() => {
        throw new Error('no context');
      }),
    ).toBe(false);
  });
});

/** Which problems get the special note about an old browser. */
describe('isWebGLFailure', () => {
  it('classifies the probe throw as a WebGL failure', () => {
    expect(isWebGLFailure(new Error(WEBGL_UNAVAILABLE_MESSAGE))).toBe(true);
  });

  it('classifies a constructor WebGL error as a WebGL failure', () => {
    expect(isWebGLFailure(new Error('Failed to initialize WebGL.'))).toBe(true);
  });

  it('classifies the v6 GPUInitializationError by name, even without WebGL in the message', () => {
    const err = new Error('something went wrong creating the context');
    err.name = 'GPUInitializationError';
    expect(isWebGLFailure(err)).toBe(true);
  });

  it('does not classify any other map failure as a WebGL failure', () => {
    expect(isWebGLFailure(new Error("Map container 'x' not found."))).toBe(false);
    expect(isWebGLFailure(new Error('style failed to load'))).toBe(false);
    expect(isWebGLFailure(null)).toBe(false);
  });
});
