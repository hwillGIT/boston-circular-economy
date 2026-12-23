#!/bin/sh
# Stops a build that lacks the local prototype source, and names what to add.
# The Dockerfile and ./prototype start both run it, so both give one message.
#   sh prototype-preflight.sh [folder]    exit 0: ready, exit 1: names missing
dir="${1:-.}"
missing=""
miss() {
  missing="$missing
  $1"
}
# The repository tracks its own client/, package.json and package-lock.json,
# so each of the three is tested for a part that only the prototype has.
# Event registration is a prototype feature that marks the prototype client.
for file in server/package.json server/src/index.ts dev.db client/package.json; do
  [ -f "$dir/$file" ] || miss "$file"
done
marker=client/src/lib/api/eventRegistrations.ts
[ -f "$dir/$marker" ] || miss "$marker (the prototype client)"
# npm installs the server packages only when "workspaces" lists the server folder.
tr -d '[:space:]' 2>/dev/null <"$dir/package.json" |
  grep -Eo '"workspaces":(\{"packages":)?\[[^]]*\]' |
  grep -Eq '[[,]"(\./)?(server|\*)/?"[],]' ||
  miss 'the "server" workspace in package.json'
# npm ci needs a lockfile entry for the server folder.
grep -Eq '^[[:space:]]*"server":[[:space:]]*\{' "$dir/package-lock.json" 2>/dev/null ||
  miss 'the "server" entry in package-lock.json'

[ -z "$missing" ] && exit 0

echo "The prototype cannot build: the local prototype source is not in this folder."
echo "Missing:$missing"
echo "Fix: make a separate copy of this folder. In that copy, delete client/ and"
echo "server/. Then copy the prototype's client/, server/, package.json,"
echo "package-lock.json, dev.db and dev.db-wal (if present) into it."
echo "Do not commit them."
echo "Then run ./prototype start in that copy. Steps: docs/docker.md"
exit 1
