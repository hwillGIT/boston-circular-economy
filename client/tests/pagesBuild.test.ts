/**
 * @fileoverview pagesBuild.test.ts
 *
 * Checks two things that only go wrong once the site is online: letters in the wrong font, and
 * links that lead nowhere.
 */

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import * as config from '../vite.config';

/** The style file that loads the fonts. */
const css = fileURLToPath(new URL('../public/css/public.css', import.meta.url));
/** Every font address written in it. */
const fontUrls = [...readFileSync(css, 'utf8').matchAll(/url\(([^)]*\/fonts\/[^)]*)\)/g)].map(
  (match) => match[1],
);

/** Whether those fonts exist where the site looks for them. */
describe('self-hosted fonts', () => {
  it('uses paths relative to the stylesheet, so the base path applies', () => {
    expect(fontUrls.length).toBeGreaterThan(0);
    expect(fontUrls.filter((url) => url.startsWith('/'))).toEqual([]);
  });

  it('points at font files that exist', () => {
    const missing = fontUrls.filter((url) => !existsSync(new URL(url, `file://${css}`)));
    expect(missing).toEqual([]);
  });
});

/**
 * Whether the copy of the start page is made. GitHub Pages needs it for links such as
 * `/explore`.
 */
describe('pagesFallback', () => {
  it('writes 404.html as a copy of index.html', () => {
    const plugin = config.pagesFallback();
    const emitFile = vi.fn();
    const generate = plugin.generateBundle as (
      this: unknown,
      options: unknown,
      bundle: unknown,
    ) => void;
    generate.call(
      { emitFile, error: vi.fn() },
      {},
      { 'index.html': { type: 'asset', source: '<html></html>' } },
    );
    expect(emitFile).toHaveBeenCalledWith({
      type: 'asset',
      fileName: '404.html',
      source: '<html></html>',
    });
  });
});
