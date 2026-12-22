#!/usr/bin/env bash
# Checks that the start, status, check and health probes call served routes.
#   scripts/check-probe-routes.sh [tree]
# Served routes: the GET paths in openapi.json.
# Assumed routes: the pages "/" and "/search" of the built client. openapi.json
# lists API paths only, so no file in the tree proves these two.
set -u
root="$(cd "${1:-.}" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
pass=0
fail=0
ok() { pass=$((pass + 1)); echo "ok    $1"; }
bad() { fail=$((fail + 1)); echo "FAIL  $1"; }

printf '%s\n' / /search >"$work/assumed"
# A failed read can leave a partial list, so it ends the run.
if python3 -I - "$root/client/src/api/openapi.json" >"$work/routes" <<'EOF'
import json, sys
paths = json.load(open(sys.argv[1]))["paths"]
print("\n".join(p for p, ops in paths.items() if "get" in ops))
EOF
then
  ok "the served routes are read"
else
  bad "the served routes are read"
  echo "passed $pass, failed $fail"
  exit 1
fi

# Each source is read on its own, so an empty result cannot hide behind the other.
script_probes="$(grep -o '\$URL/[^"]*' "$root/prototype" | sed 's/^\$URL//')"
health_probes="$(grep -A1 '^HEALTHCHECK' "$root/Dockerfile" | grep -o "+'/[^']*'" | sed "s/^+'//; s/'\$//")"
[ -n "$script_probes" ] || bad "the prototype script names a probe"
[ -n "$health_probes" ] || bad "the health check names a probe"
while read -r probe; do
  [ -n "$probe" ] || continue
  if grep -Fqx -- "${probe%%\?*}" "$work/routes"; then
    ok "$probe is served"
  elif grep -Fqx -- "${probe%%\?*}" "$work/assumed"; then
    ok "$probe is assumed served"
  else
    bad "$probe is not served"
  fi
done <<<"$script_probes
$health_probes"

# Run the commands against a stand-in that answers served and assumed routes.
mkdir -p "$work/bin" "$work/tree"
cp "$root/prototype" "$work/tree/"
printf '#!/bin/sh\nexit 0\n' >"$work/tree/prototype-preflight.sh"
printf '#!/bin/sh\nexit 0\n' >"$work/bin/docker"
printf '#!/bin/sh\nexit 0\n' >"$work/bin/sleep"
cat >"$work/bin/curl" <<EOF
#!/usr/bin/env bash
path="\${!#}"
path="\${path#http://localhost:*/}"
grep -Fqx -- "/\${path%%\?*}" "$work/routes" "$work/assumed" || exit 22
EOF
chmod +x "$work/bin/"*

for command in start check; do
  output="$(PATH="$work/bin:$PATH" bash "$work/tree/prototype" "$command" 2>&1)"
  status=$?
  if [ "$status" -eq 0 ]; then ok "$command succeeds"; else
    bad "$command succeeds (exit $status)"
    echo "$output" | sed 's/^/      /'
  fi
done
if PATH="$work/bin:$PATH" bash "$work/tree/prototype" status 2>&1 | grep -q '^Answering at '; then
  ok "status reports an answer"
else
  bad "status reports an answer"
fi

# The check fails on each broken input. A nested run skips these cases.
if [ -z "${PROBE_CHECK_NESTED:-}" ]; then
  mutant="$work/mutant"
  fresh() {
    rm -rf "$mutant"
    mkdir -p "$mutant/client/src/api"
    cp "$root/prototype" "$root/Dockerfile" "$mutant/"
    cp "$root/client/src/api/openapi.json" "$mutant/client/src/api/"
  }
  # edit <file> <sed script>
  edit() {
    sed "$2" "$mutant/$1" >"$work/edited" && cat "$work/edited" >"$mutant/$1"
  }
  # rejects <name> <line> [path]: the nested run fails and prints that line.
  rejects() {
    local out status
    out="$(PROBE_CHECK_NESTED=1 PATH="${3:-$PATH}" bash "$0" "$mutant" 2>&1)"
    status=$?
    if [ "$status" -ne 0 ] && grep -qxF "FAIL  $2" <<<"$out"; then
      ok "the check rejects $1"
    else
      bad "the check rejects $1 (exit $status)"
    fi
  }

  mkdir -p "$work/badpy"
  printf '#!/bin/sh\n"%s" "$@"\nexit 1\n' "$(command -v python3)" >"$work/badpy/python3"
  chmod +x "$work/badpy/python3"
  fresh
  rejects "a python3 failure" "the served routes are read" "$work/badpy:$PATH"
  fresh
  edit Dockerfile "s|+'/api/v1/ping'|+route|"
  rejects "a health check with no readable probe" "the health check names a probe"
  fresh
  edit prototype 's|\$URL/|$BASE/|g'
  rejects "a script with no readable probe" "the prototype script names a probe"
  fresh
  edit prototype 's|\$URL/api/v1/ping|$URL/api/v1/p.ng|g'
  rejects "a probe that matches a route only as a pattern" "/api/v1/p.ng is not served"
fi

echo "passed $pass, failed $fail"
[ "$fail" -eq 0 ]
