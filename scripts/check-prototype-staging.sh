#!/usr/bin/env bash
# Checks that the image build cannot fail on an absent file without naming it.
#   scripts/check-prototype-staging.sh [tree]   (a tree without prototype source)
set -u
root="$(cd "${1:-.}" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
pass=0
fail=0
ok() { pass=$((pass + 1)); echo "ok    $1"; }
bad() { fail=$((fail + 1)); echo "FAIL  $1"; }

message="$(sh "$root/prototype-preflight.sh" "$root" 2>&1)"
status=$?
if [ "$status" -eq 1 ] && grep -q '^Fix:' <<<"$message"; then
  ok "preflight stops with a fix when the source is absent"
else
  bad "preflight stops with a fix when the source is absent (exit $status)"
fi

# Each COPY source is in the tree, or the preflight names it.
while read -r -a words; do
  from=""
  sources=()
  for word in "${words[@]:1}"; do
    case "$word" in
      --from=*) from="${word#--from=}" ;;
      --*) ;;
      *) sources+=("$word") ;;
    esac
  done
  # The last word is the destination.
  unset "sources[$((${#sources[@]} - 1))]"
  case "$from" in
    "" | source) ;;
    *) continue ;;
  esac
  for source in "${sources[@]}"; do
    path="${source#/src/}"
    if [ -e "$root/$path" ]; then
      ok "COPY ${from:+--from=$from }$source is in the tree"
    elif [ "$from" = "source" ] && grep -qx "  $path" <<<"$message"; then
      ok "COPY --from=source $source is absent and the preflight names it"
    else
      bad "COPY ${from:+--from=$from }$source is absent and unguarded"
    fi
  done
done < <(grep '^COPY ' "$root/Dockerfile")

if grep -q '^RUN sh prototype-preflight.sh$' "$root/Dockerfile"; then
  ok "the image build runs the preflight"
else
  bad "the image build runs the preflight"
fi

# A tree with the source passes.
staged="$work/staged"
mkdir -p "$staged/server/src"
touch "$staged/server/package.json" "$staged/server/src/index.ts" "$staged/dev.db"
echo '{"workspaces":["client","server"]}' >"$staged/package.json"
if sh "$root/prototype-preflight.sh" "$staged" >/dev/null 2>&1; then
  ok "preflight passes a staged tree"
else
  bad "preflight passes a staged tree"
fi

# ./prototype start stops before it builds. The docker on PATH only records calls.
mkdir -p "$work/bin"
cat >"$work/bin/docker" <<EOF
#!/bin/sh
echo "\$*" >>"$work/docker.log"
EOF
printf '#!/bin/sh\nexit 0\n' >"$work/bin/curl"
chmod +x "$work/bin/docker" "$work/bin/curl"
output="$(PATH="$work/bin:$PATH" bash "$root/prototype" start 2>&1)"
status=$?
if [ "$status" -ne 0 ] && grep -qx '  dev.db' <<<"$output" && ! grep -q 'compose up' "$work/docker.log"; then
  ok "start stops with the missing names before any build"
else
  bad "start stops with the missing names before any build (exit $status)"
fi

echo "passed $pass, failed $fail"
[ "$fail" -eq 0 ]
