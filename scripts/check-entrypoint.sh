#!/usr/bin/env bash
# Checks the file faults of docker-entrypoint.sh on a temporary folder.
#   scripts/check-entrypoint.sh [tree]
# The node on PATH is a stand-in, so the database read is outside this check.
set -u
root="$(cd "${1:-.}" && pwd)"
work="$(mktemp -d)"
trap 'chmod -R u+w "$work"; rm -rf "$work"' EXIT
pass=0
fail=0
ok() { pass=$((pass + 1)); echo "ok    $1"; }
bad() { fail=$((fail + 1)); echo "FAIL  $1"; }

mkdir -p "$work/bin"
printf '#!/bin/sh\nexit 0\n' >"$work/bin/node"
# This cp stops part way when CP_FAILS is set.
printf '#!/bin/sh\nif [ -n "${CP_FAILS:-}" ]; then printf part >"$2"; exit 1; fi\nexec "%s" "$@"\n' \
  "$(command -v cp)" >"$work/bin/cp"
chmod +x "$work/bin/"*

# fresh <case>: an image folder with a read-only seed and no saved data.
fresh() {
  app="$work/$1"
  mkdir -p "$app/seed" "$app/server" "$app/data"
  echo seed >"$app/seed/dev.db"
  echo sha1 >"$app/seed/dev.db.sha256"
  chmod 444 "$app/seed/dev.db"
}
run() {
  output="$(APP_DIR="$app" PATH="$work/bin:$PATH" sh "$root/docker-entrypoint.sh" echo served 2>&1)"
  status=$?
}
# stops <name> <text>: exit 1, the text is printed and the server does not run.
stops() {
  run
  if [ "$status" -eq 1 ] && grep -qF "$2" <<<"$output" && ! grep -qx served <<<"$output"; then
    ok "$1"
  else
    bad "$1 (exit $status)"
  fi
}

fresh first
run
if [ "$status" -eq 0 ] && grep -qx served <<<"$output" && [ -w "$app/data/dev.db" ]; then
  ok "first start seeds a writable file and runs the command"
else
  bad "first start seeds a writable file and runs the command (exit $status)"
fi
echo saved >"$app/data/dev.db"
echo sha2 >"$app/seed/dev.db.sha256"
run
if [ "$(cat "$app/data/dev.db")" = saved ] && grep -q '^Notice:' <<<"$output"; then
  ok "a new seed keeps the saved data and says so"
else
  bad "a new seed keeps the saved data and says so"
fi
chmod 444 "$app/data/dev.db"
stops "a read-only database stops and names the fix" "cannot be written"

fresh old-log
echo rows >"$app/data/dev.db-wal"
stops "a log without its database stops and names the fix" "without its database"

fresh warned
echo "Warning: the seed holds 4 accounts and 1 sessions." >"$app/seed/dev.db.warning"
run
if [ "$status" -eq 0 ] && grep -q '^Warning: the seed holds 4 accounts' <<<"$output"; then
  ok "each start repeats the account warning"
else
  bad "each start repeats the account warning (exit $status)"
fi

fresh no-seed
rm -f "$app/seed/dev.db"
stops "an image with no seed stops and names the fix" "holds no seed data"

fresh cut
export CP_FAILS=1
stops "a copy that stops part way names the fix" "could not be copied"
unset CP_FAILS
if [ -z "$(ls -A "$app/data")" ]; then
  ok "a copy that stops part way leaves no database"
else
  bad "a copy that stops part way leaves no database"
fi

fresh locked
chmod 555 "$app/data"
stops "a read-only data folder stops and names the fix" "cannot be written"

echo "passed $pass, failed $fail"
[ "$fail" -eq 0 ]
