#!/usr/bin/env bash
# Checks that the start, status, check and health probes call served routes.
#   scripts/check-probe-routes.sh [tree]
# Served routes: the GET paths in openapi.json, and the pages "/" and "/search".
set -u
root="$(cd "${1:-.}" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
pass=0
fail=0
ok() { pass=$((pass + 1)); echo "ok    $1"; }
bad() { fail=$((fail + 1)); echo "FAIL  $1"; }

python3 -I - "$root/client/src/api/openapi.json" >"$work/routes" <<'EOF'
import json, sys
paths = json.load(open(sys.argv[1]))["paths"]
print("\n".join([p for p, ops in paths.items() if "get" in ops] + ["/", "/search"]))
EOF

probes="$(
  grep -o '\$URL/[^"]*' "$root/prototype" | sed 's/^\$URL//'
  grep -A1 '^HEALTHCHECK' "$root/Dockerfile" | grep -o "+'/[^']*'" | sed "s/^+'//; s/'\$//"
)"
while read -r probe; do
  if grep -qx "${probe%%\?*}" "$work/routes"; then
    ok "$probe is served"
  else
    bad "$probe is not served"
  fi
done <<<"$probes"

# Run the commands against a stand-in that answers served routes only.
mkdir -p "$work/bin" "$work/tree"
cp "$root/prototype" "$work/tree/"
printf '#!/bin/sh\nexit 0\n' >"$work/tree/prototype-preflight.sh"
printf '#!/bin/sh\nexit 0\n' >"$work/bin/docker"
printf '#!/bin/sh\nexit 0\n' >"$work/bin/sleep"
cat >"$work/bin/curl" <<EOF
#!/usr/bin/env bash
path="\${!#}"
path="\${path#http://localhost:*/}"
grep -qx "/\${path%%\?*}" "$work/routes" || exit 22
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

echo "passed $pass, failed $fail"
[ "$fail" -eq 0 ]
