import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react-swc'
import { tanstackRouter } from '@tanstack/router-plugin/vite'

/**
 * Adds `404.html` to the build as a copy of `index.html`.
 *
 * GitHub Pages sends `404.html`, with status 404, for a path that has no file. The app then loads at
 * every route path, such as a reload of `/search`.
 *
 * @returns A build plugin. The build fails when the bundle has no `index.html`.
 */
export function pagesFallback(): Plugin {
  return {
    name: 'pages-fallback',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const index = bundle['index.html']
      if (index?.type !== 'asset') {
        return this.error('pages-fallback: the bundle has no index.html to copy')
      }
      this.emitFile({ type: 'asset', fileName: '404.html', source: index.source })
    },
  }
}

export default defineConfig({
  base: '/boston-circular-economy/',
  plugins: [
    tanstackRouter({ routesDirectory: './src/pages' }),
    react(),
    pagesFallback(),
  ],
  server: {
    proxy: {
      // During `npm run dev`, forward API calls to the local FastAPI server.
      '/api': 'http://127.0.0.1:8000',
    },
  },
})
