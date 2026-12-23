/**
 * @fileoverview vite.config.ts
 *
 * Tells Vite how to build the site and how to run it while we work on it.
 */

import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react-swc'
import { tanstackRouter } from '@tanstack/router-plugin/vite'

/**
 * Makes links work on GitHub Pages.
 *
 * GitHub Pages only knows files, and `/explore` is not one. It shows `404.html` whenever it
 * finds nothing, so we put a copy of our start page there. The start page then opens the right
 * page.
 */
export function pagesFallback(): Plugin {
  return {
    name: 'pages-fallback',
    apply: 'build',
    enforce: 'post',
    /** Makes that copy at the end of a build. */
    generateBundle(_options, bundle) {
      const index = bundle['index.html']
      if (index?.type !== 'asset') {
        return this.error('pages-fallback: the bundle has no index.html to copy')
      }
      this.emitFile({ type: 'asset', fileName: '404.html', source: index.source })
    },
  }
}

/**
 * The settings.
 *
 * - `base`: the folder our site lives in on GitHub Pages.
 * - `plugins`: page addresses from file names, React, and the copy described above.
 * - `server.proxy`: while developing, questions to `/api` go to the server on your own
 *   computer.
 */
export default defineConfig({
  base: '/boston-circular-economy/',
  plugins: [
    tanstackRouter({ routesDirectory: './src/pages' }),
    react(),
    pagesFallback(),
  ],
  server: {
    proxy: {
      // While developing, questions to `/api` go to the server on your own computer.
      '/api': 'http://127.0.0.1:8000',
    },
  },
})
