// Stops the image build when the server imports a package that the image lacks.
//   node prototype-imports.mjs <esbuild metafile> [package ...]
// Resolves from the folder of this file, so the file sits beside the bundle.
// Exit 0: each static import of the bundle, and each named package, resolves.
// Exit 1: prints the names that do not resolve.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [metafile, ...extra] = process.argv.slice(2);
const { outputs } = JSON.parse(readFileSync(metafile, 'utf8'));
// A dynamic import may name an optional package, so only static ones count.
const imported = Object.values(outputs)
  .flatMap((output) => output.imports)
  .filter((entry) => entry.external && entry.kind === 'import-statement')
  .map((entry) => entry.path);

function resolves(name) {
  try {
    const url = import.meta.resolve(name);
    return !url.startsWith('file:') || existsSync(fileURLToPath(url));
  } catch {
    return false;
  }
}

const missing = [...new Set([...imported, ...extra])].filter((name) => !resolves(name));
if (missing.length > 0) {
  console.error('The server imports packages that the image does not hold:');
  for (const name of missing) console.error(`  ${name}`);
  console.error('Fix: add each one to "dependencies" in server/package.json,');
  console.error('then update package-lock.json.');
  process.exit(1);
}
