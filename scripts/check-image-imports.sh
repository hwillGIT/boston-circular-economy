#!/usr/bin/env bash
# Checks that the image build names each server import that the image lacks.
#   scripts/check-image-imports.sh [tree]
# The fixture is a folder with the layout of the image. It needs node only.
set -u
root="$(cd "${1:-.}" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
pass=0
fail=0
ok() { pass=$((pass + 1)); echo "ok    $1"; }
bad() { fail=$((fail + 1)); echo "FAIL  $1"; }

# package <folder> <name>: an installed package with one entry file.
package() {
  mkdir -p "$1/node_modules/$2"
  echo "{\"name\":\"$2\",\"main\":\"index.js\"}" >"$1/node_modules/$2/package.json"
  : >"$1/node_modules/$2/index.js"
}
package "$work" hoisted
package "$work/server" nested
mkdir -p "$work/server/dist"
cp "$root/prototype-imports.mjs" "$work/server/dist/"

# meta <kind> <name>...: a metafile whose bundle imports the names.
meta() {
  local kind="$1" list="" name
  shift
  for name in "$@"; do
    list="$list${list:+,}{\"path\":\"$name\",\"kind\":\"$kind\",\"external\":true}"
  done
  echo "{\"outputs\":{\"dist/index.js\":{\"imports\":[$list]}}}" >"$work/meta.json"
}
run() {
  output="$(cd "$work" && node server/dist/prototype-imports.mjs meta.json "$@" 2>&1)"
  status=$?
}
# passes <name>
passes() {
  if [ "$status" -eq 0 ]; then ok "passes $1"; else bad "passes $1 (exit $status)"; fi
}
# stops <name> <package>: exit 1, and the package is named on its own line.
stops() {
  if [ "$status" -eq 1 ] && grep -qxF "  $2" <<<"$output"; then
    ok "stops on $1"
  else
    bad "stops on $1 (exit $status)"
  fi
}

meta import-statement hoisted nested node:path path
run
passes "root, server and built-in imports"
meta import-statement hoisted absent
run
stops "an import that no folder holds" absent
meta import-statement hoisted/colors
run
stops "a file that the installed version lacks" hoisted/colors
meta dynamic-import absent
run
passes "an optional dynamic import"
meta import-statement
run nested absent
stops "a named package that is absent" absent
meta require-call absent
run
stops "a require() that no folder holds" absent
meta require-call hoisted nested node:path path
run
passes "require() of root, server and built-in packages"
# A package can give require() and import different files.
package "$work/server" required-only
echo '{"name":"required-only","exports":{".":{"require":"./index.js"}}}' \
  >"$work/server/node_modules/required-only/package.json"
meta require-call required-only
run
passes "a package that exports to require() only"
meta import-statement required-only
run
stops "an import of a package that exports to require() only" required-only

for line in \
  'COPY --from=build /app/server/node_modules ./server/node_modules' \
  'COPY --from=build /app/server/package.json ./server/'; do
  if grep -qxF "$line" "$root/Dockerfile"; then ok "Dockerfile: $line"; else bad "Dockerfile: $line"; fi
done
if grep -q 'node server/dist/prototype-imports.mjs' "$root/Dockerfile"; then
  ok "the image build runs the import check"
else
  bad "the image build runs the import check"
fi
if grep -q '/opt/bundler/node_modules/.bin/esbuild' "$root/Dockerfile"; then
  ok "the image build runs its own bundler"
else
  bad "the image build runs its own bundler"
fi

echo "passed $pass, failed $fail"
[ "$fail" -eq 0 ]
