// Stops the image build when the server imports a package that the image lacks.
//   node prototype-imports.mjs <esbuild metafile> [package ...]
// Resolves from the folder of this file, so the file sits beside the bundle.
// Exit 0: each static import and require() of the bundle, and each named
// package, resolves.
// Exit 1: prints the names that do not resolve.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const [metafile, ...extra] = process.argv.slice(2);
const { outputs } = JSON.parse(readFileSync(metafile, 'utf8'));
const require = createRequire(import.meta.url);
// A dynamic import may name an optional package, so its kind has no resolver.
// A package can give require() and import different files, so each kind
// resolves in its own way.
const resolvers = {
  'import-statement': (name) => {
    const url = import.meta.resolve(name);
    return !url.startsWith('file:') || existsSync(fileURLToPath(url));
  },
  'require-call': (name) => require.resolve(name),
};
const imported = Object.values(outputs)
  .flatMap((output) => output.imports)
  .filter((entry) => entry.external && Object.hasOwn(resolvers, entry.kind));
const named = extra.map((path) => ({ path, kind: 'import-statement' }));

function resolves({ path, kind }) {
  try {
    return Boolean(resolvers[kind](path));
  } catch {
    return false;
  }
}

const unresolved = [...imported, ...named].filter((entry) => !resolves(entry));
const missing = [...new Set(unresolved.map((entry) => entry.path))];
if (missing.length > 0) {
  console.error('The server imports packages that the image does not hold:');
  for (const name of missing) console.error(`  ${name}`);
  console.error('Fix: add each one to "dependencies" in server/package.json,');
  console.error('then update package-lock.json.');
  process.exit(1);
}
