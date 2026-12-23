import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'
import explainCode from './eslint-rules/explain-code.js'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
  },
  {
    // CONTRIBUTING.md says how to write these comments. Generated files are not ours to explain.
    files: ['**/*.{ts,tsx}'],
    ignores: ['src/routeTree.gen.ts', 'src/api/schema.d.ts'],
    plugins: { project: { rules: { 'explain-code': explainCode } } },
    rules: { 'project/explain-code': 'error' },
  },
])
