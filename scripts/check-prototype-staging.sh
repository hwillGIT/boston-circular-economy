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

# The line that the preflight prints for a COPY source that the prototype
# supplies. The repository tracks some of these paths, so presence is no guard.
guard_for() {
  case "$1" in
    client | client/*) echo '^  client/' ;;
    server/*) echo '^  server/' ;;
    package.json) echo ' in package\.json$' ;;
    package-lock.json) echo ' in package-lock\.json$' ;;
    dev.db | 'dev.db*') echo '^  dev\.db$' ;;
  esac
}

# Each prototype COPY source is guarded, and each other source is in the tree.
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
    guard="$(guard_for "$path")"
    if [ -n "$guard" ]; then
      if [ "$from" = "source" ] && grep -q "$guard" <<<"$message"; then
        ok "COPY --from=source $source is guarded by the preflight"
      else
        bad "COPY ${from:+--from=$from }$source is unguarded"
      fi
    elif [ -e "$root/$path" ]; then
      ok "COPY ${from:+--from=$from }$source is in the tree"
    else
      bad "COPY ${from:+--from=$from }$source is absent"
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
mkdir -p "$staged/server/src" "$staged/client/src/lib/api"
touch "$staged/server/package.json" "$staged/server/src/index.ts" "$staged/dev.db" \
  "$staged/client/package.json" "$staged/client/src/lib/api/eventRegistrations.ts"
echo '{"workspaces":["client","server"]}' >"$staged/package.json"
printf '{\n  "packages": {\n    "server": {\n    }\n  }\n}\n' >"$staged/package-lock.json"

# passes <name>: the preflight accepts the tree in $work/case.
passes() {
  if sh "$root/prototype-preflight.sh" "$work/case" >/dev/null 2>&1; then
    ok "preflight passes $1"
  else
    bad "preflight passes $1"
  fi
}
# stops <name> <line>: the preflight rejects $work/case and prints that line.
stops() {
  local out status
  out="$(sh "$root/prototype-preflight.sh" "$work/case" 2>&1)"
  status=$?
  if [ "$status" -eq 1 ] && grep -qxF "  $2" <<<"$out"; then
    ok "preflight stops on $1"
  else
    bad "preflight stops on $1 (exit $status)"
  fi
}
fresh() {
  rm -rf "$work/case"
  cp -R "$staged" "$work/case"
}

lock='the "server" entry in package-lock.json'
workspace='the "server" workspace in package.json'
marker='client/src/lib/api/eventRegistrations.ts (the prototype client)'

fresh
passes "a staged tree"
fresh
printf '{\n  "workspaces": [\n    "client",\n    "./server"\n  ]\n}\n' >"$work/case/package.json"
passes 'a "./server" workspace on its own line'
fresh
echo '{"workspaces":{"packages":["client","server"]}}' >"$work/case/package.json"
passes "workspaces in the object form"

# A partly staged tree stops, and names the part.
fresh
cp "$root/package-lock.json" "$work/case/package-lock.json"
stops "the repository's package-lock.json" "$lock"
fresh
rm "$work/case/package-lock.json"
stops "an absent package-lock.json" "$lock"
fresh
rm -rf "$work/case/client"
mkdir "$work/case/client"
cp -R "$root/client/src" "$root/client/package.json" "$work/case/client/"
stops "the repository's client/" "$marker"
# Ported prototype folders reach the repository, so one folder is no proof.
mkdir -p "$work/case/client/src/decision"
stops "the repository's client/ with a decision folder" "$marker"
fresh
rm -rf "$work/case/client"
stops "an absent client/" "client/package.json"
fresh
cp "$root/package.json" "$work/case/package.json"
stops "the repository's package.json" "$workspace"
fresh
echo '{"workspaces":["client"],"scripts":{"server":"x"}}' >"$work/case/package.json"
stops 'a "server" script with no server workspace' "$workspace"

# COPY . . sends the build context to the source stage.
for pattern in 'prototype-data-backup-*' '**/.venv' '**/__pycache__' '**/.npmrc'; do
  if grep -qxF "$pattern" "$root/.dockerignore"; then
    ok ".dockerignore excludes $pattern"
  else
    bad ".dockerignore excludes $pattern"
  fi
done

# Lists each database name that the context keeps, at three depths. The last
# matching line wins. A pattern also matches all files of a folder that it names.
kept="$(python3 -I - "$root/.dockerignore" <<'PY'
import sys
from fnmatch import fnmatchcase

lines = [line.strip() for line in open(sys.argv[1])]
rules = [line for line in lines if line and not line.startswith("#")]


def matches(pattern, parts):
    if pattern.startswith("**/"):
        return any(fnmatchcase(part, pattern[3:]) for part in parts)
    wanted = pattern.split("/")
    return len(parts) >= len(wanted) and all(map(fnmatchcase, parts, wanted))


names = """dev.db dev.db-wal dev.db-shm dev.db-journal dev.db.bak dev.db.old
dev.db~ dev.db_backup a.db a.db2 a.db3 a.db3-journal a.sqlite a.sqlite2
a.sqlite3 a.sqlite3-shm a.sqlite_backup a.sqlite-journal a.sqlite.old
a.sqlitedb a.duckdb a.duckdb.wal a.duckdb_backup a.bak""".split()
for folder in ("", "server/", "server/src/db/"):
    for name in names:
        path = folder + name
        keep = True
        for rule in rules:
            if matches(rule.lstrip("!"), path.split("/")):
                keep = rule.startswith("!")
        if keep:
            print(path)
PY
)"
if [ "$kept" = "$(printf 'dev.db\ndev.db-wal')" ]; then
  ok "the build context keeps no database but dev.db and dev.db-wal"
else
  bad "the build context keeps no database but dev.db and dev.db-wal:"
  sed 's/^/        /' <<<"$kept"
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
