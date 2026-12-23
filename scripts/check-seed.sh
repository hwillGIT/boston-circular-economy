#!/usr/bin/env bash
# Checks the seed step of the image build. It needs python3 only.
#   scripts/check-seed.sh [tree]
set -u
root="$(cd "${1:-.}" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
pass=0
fail=0
ok() { pass=$((pass + 1)); echo "ok    $1"; }
bad() { fail=$((fail + 1)); echo "FAIL  $1"; }

# make <folder> <listings> <accounts>: a database whose rows are in the
# write-ahead log only, as a stopped or running server leaves it.
make() {
  mkdir -p "$1"
  python3 -I - "$1/dev.db" "$2" "$3" <<'PY'
import os, sqlite3, sys
db = sqlite3.connect(sys.argv[1], isolation_level=None)
db.execute("pragma journal_mode = wal")
db.execute("pragma wal_autocheckpoint = 0")
db.execute("create table locations (name text)")
db.execute("create table users (email text)")
db.execute("create table sessions (token text)")
db.executemany("insert into locations values (?)", [("place",)] * int(sys.argv[2]))
db.executemany("insert into users values (?)", [("a@example.org",)] * int(sys.argv[3]))
os._exit(0)  # No close, so no checkpoint.
PY
}
# seed <case>: runs the step on $work/<case>, writing $work/<case>.db.
seed() {
  output="$(python3 -I "$root/prototype-seed.py" "$work/$1" "$work/$1.db" 2>&1)"
  status=$?
}
rows() {
  python3 -I -c 'import sqlite3,sys; print(sqlite3.connect(sys.argv[1]).execute("select count(*) from locations").fetchone()[0])' "$1"
}
# stops <case> <line>
stops() {
  seed "$1"
  if [ "$status" -eq 1 ] && grep -qF "$2" <<<"$output" && [ ! -e "$work/$1.db" ]; then
    ok "$1: stops and names the fault"
  else
    bad "$1: stops and names the fault (exit $status)"
  fi
}

make "$work/wal" 3 0
before="$(cat "$work/wal/dev.db" "$work/wal/dev.db-wal" | shasum | cut -d' ' -f1)"
seed wal
if [ "$status" -eq 0 ] && grep -qx 'Seed listings: 3' <<<"$output" && [ "$(rows "$work/wal.db")" = 3 ]; then
  ok "wal: the output holds the rows of the write-ahead log"
else
  bad "wal: the output holds the rows of the write-ahead log (exit $status)"
fi
if [ ! -e "$work/wal.db-wal" ]; then ok "wal: the output is one file"; else bad "wal: the output is one file"; fi
if [ "$before" = "$(cat "$work/wal/dev.db" "$work/wal/dev.db-wal" | shasum | cut -d' ' -f1)" ]; then
  ok "wal: the input files stay unchanged"
else
  bad "wal: the input files stay unchanged"
fi
if ! grep -q '^Warning' <<<"$output" && [ ! -e "$work/wal.db.warning" ]; then
  ok "wal: no account warning"
else
  bad "wal: no account warning"
fi
cp "$work/wal.db" "$work/first.db"
rm "$work/wal.db"
seed wal
if cmp -s "$work/first.db" "$work/wal.db"; then
  ok "wal: the same input gives the same file"
else
  bad "wal: the same input gives the same file"
fi

make "$work/accounts" 2 4
seed accounts
if [ "$status" -eq 0 ] && grep -q '^Warning: the seed holds 4 accounts' <<<"$output"; then
  ok "accounts: warns"
else
  bad "accounts: warns (exit $status)"
fi

if grep -q '^Warning: the seed holds 4 accounts' "$work/accounts.db.warning" 2>/dev/null; then
  ok "accounts: the warning is kept beside the seed"
else
  bad "accounts: the warning is kept beside the seed"
fi

make "$work/empty" 0 0
stops empty "holds no listings"
make "$work/lost-wal" 3 0
rm "$work/lost-wal/dev.db-wal"
stops lost-wal "holds no listings"
mkdir -p "$work/damaged"
printf 'text, not a database, padded to pass the header read' >"$work/damaged/dev.db"
stops damaged "cannot be read"

if grep -qxF 'COPY --from=seed /seed/out/ ./seed/' "$root/Dockerfile"; then
  ok "the image takes its seed from the seed step"
else
  bad "the image takes its seed from the seed step"
fi

echo "passed $pass, failed $fail"
[ "$fail" -eq 0 ]
