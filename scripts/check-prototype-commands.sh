#!/usr/bin/env bash
# Checks that each ./prototype command works or names the fix.
#   scripts/check-prototype-commands.sh [tree]
# The PATH holds stand-ins for docker, curl, git and sleep.
set -u
root="$(cd "${1:-.}" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
pass=0
fail=0
ok() { pass=$((pass + 1)); echo "ok    $1"; }
bad() { fail=$((fail + 1)); echo "FAIL  $1"; }

mkdir -p "$work/tree" "$work/base" "$work/stubs"
cp "$root/prototype" "$work/tree/"
printf '#!/bin/sh\nexit 0\n' >"$work/tree/prototype-preflight.sh"
# The base folder holds the host tools that the script needs, and no others.
for tool in bash sh dirname seq sed date head; do
  ln -s "$(command -v "$tool")" "$work/base/$tool"
done

# stub <name> <line>...: a command on the PATH.
stub() {
  local name="$1"
  shift
  printf '%s\n' '#!/bin/sh' "$@" >"$work/stubs/$name"
  chmod +x "$work/stubs/$name"
}
reset_stubs() {
  stub docker 'case "$*" in "compose "*"$FAILS"*) exit 1 ;; "compose exec "*dev.db.warning*) echo "Warning: the seed holds 4 accounts" ;; "compose exec "*) echo 204 ;; esac'
  stub curl 'exit 0'
  stub git 'exit 128'
  stub sleep 'exit 0'
}
# run <command>: uses the stubs and the base tools only.
run() {
  output="$(PATH="$work/stubs:$work/base" FAILS="${FAILS:-never}" bash "$work/tree/prototype" "$@" 2>&1)"
  status=$?
}
# says <name> <exit> <text>
says() {
  if [ "$status" -eq "$2" ] && grep -qF -- "$3" <<<"$output"; then
    ok "$1"
  else
    bad "$1 (exit $status)"
  fi
}

reset_stubs
rm "$work/stubs/curl"
for command in start status check; do
  run "$command"
  says "$command without curl names it" 1 "curl is not installed"
done

reset_stubs
rm "$work/stubs/docker"
for command in start stop status logs check reset-data; do
  run "$command"
  says "$command without Docker names it" 1 "Docker is not installed"
done

reset_stubs
run status
says "status outside git says so" 0 "commit: unknown (this folder is not a git copy)"
if ! grep -qF "changed files:" <<<"$output"; then
  ok "status outside git makes no claim on changes"
else
  bad "status outside git makes no claim on changes"
fi
stub git 'case "$1" in rev-parse) echo abc1234 ;; status) echo " M file" ;; esac'
run status
says "status in git shows the commit" 0 "commit: abc1234"
says "status in git shows changes" 0 "changed files: yes"

run start
says "start repeats the account warning" 0 "Warning: the seed holds 4 accounts"

run stop
says "stop reports success" 0 "Stopped. Your data is kept."
FAILS=down run stop
says "stop reports a failure" 1 "did not stop"

run check
says "check counts the listings" 0 "ok    listing data (204 listings)"
FAILS=exec run check
says "check fails without listing data" 1 "FAIL  listing data"

run nothing
says "an unknown command shows the usage" 1 "Usage:"

echo "passed $pass, failed $fail"
[ "$fail" -eq 0 ]
