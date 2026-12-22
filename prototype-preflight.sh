#!/bin/sh
# Stops a build that lacks the local prototype source, and names what to add.
# The Dockerfile and ./prototype start both run it, so both give one message.
#   sh prototype-preflight.sh [folder]    exit 0: ready, exit 1: names missing
dir="${1:-.}"
missing=""
for file in server/package.json server/src/index.ts dev.db; do
  [ -f "$dir/$file" ] || missing="$missing
  $file"
done
# npm installs the server packages only when the root lists the server workspace.
grep -q '"server"' "$dir/package.json" 2>/dev/null || missing="$missing
  the \"server\" workspace in package.json"

[ -z "$missing" ] && exit 0

echo "The prototype cannot build: the local prototype source is not in this folder."
echo "Missing:$missing"
echo "Fix: copy the prototype's client/, server/, package.json, package-lock.json"
echo "and dev.db into a separate copy of this folder. Do not commit them."
echo "Then run ./prototype start again. Steps: docs/docker.md"
exit 1
