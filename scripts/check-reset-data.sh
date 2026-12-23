#!/usr/bin/env bash
# Checks that ./prototype reset-data removes data only after a good backup.
#   scripts/check-reset-data.sh [tree]
# Also runs the restore command of docs/docker.md, as the guide prints it.
# The docker on PATH is a stand-in that works on a temporary folder.
# The restore cases need python3 and node 24: the SQL of the guide runs on
# real database files, through a stand-in for better-sqlite3 on node:sqlite.
set -u
root="$(cd "${1:-.}" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
pass=0
fail=0
ok() { pass=$((pass + 1)); echo "ok    $1"; }
bad() { fail=$((fail + 1)); echo "FAIL  $1"; }

mkdir -p "$work/bin"
cat >"$work/bin/docker" <<'EOF'
#!/usr/bin/env bash
echo "$*" >>"$CASE/docker.log"
case "$*" in
  "compose stop") [ "$MODE" != stop-fails ] ;;
  "compose down -v") [ "$MODE" != down-fails ] ;;
  "compose run "*)
    script="${!#}"
    # The image entrypoint prints on stdout unless the run replaces it.
    case "$*" in
      *"--entrypoint"*) ;;
      *) echo "Notice: this image carries new seed data." ;;
    esac
    [ "$MODE" = run-fails ] && { echo "daemon error" >&2; exit 1; }
    case "$script" in
      *"tar "* | *"cat "*)
        [ "$MODE" = copy-fails ] && { printf 'part'; exit 1; }
        [ "$MODE" = copy-silent ] && exit 0
        [ "$MODE" = copy-noisy ] && echo "a log line"
        ;;
    esac
    data="$CASE/data"
    [ "$MODE" = list-fails ] && data="$CASE/absent"
    sh -c "${script//\/app\/data/$data}"
    ;;
esac
EOF
chmod +x "$work/bin/docker"

# run_case NAME MODE ANSWER: sets $CASE, $status and $output.
run_case() {
  export CASE="$work/$1" MODE="$2"
  mkdir -p "$CASE/data"
  cp "$root/prototype" "$CASE/prototype"
  if [ "$1" != empty ]; then
    printf 'database bytes\000\n' >"$CASE/data/dev.db"
    printf 'unsaved rows\n' >"$CASE/data/dev.db-wal"
  fi
  : >"$CASE/docker.log"
  output="$(echo "$3" | PATH="$work/bin:$PATH" bash "$CASE/prototype" reset-data 2>&1)"
  status=$?
}
removed() { grep -qx 'compose down -v' "$CASE/docker.log"; }
backups() { find "$CASE" -maxdepth 1 -name 'prototype-data-backup-*' | wc -l | tr -d ' '; }

for mode in run-fails copy-fails copy-silent copy-noisy list-fails stop-fails; do
  run_case "$mode" "$mode" yes
  if [ "$status" -ne 0 ] && ! removed && [ "$(backups)" = 0 ]; then
    ok "$mode: aborts, keeps the data, leaves no backup file"
  else
    bad "$mode: exit $status, data removed: $(removed && echo yes || echo no), files: $(backups)"
  fi
done

run_case good good yes
if [ "$status" -eq 0 ] && removed; then ok "good: resets"; else bad "good: exit $status"; fi
file="$(find "$CASE" -maxdepth 1 -name 'prototype-data-backup-*' | head -1)"
restore="$CASE/restore"
mkdir -p "$restore"
# A backup is an archive of the data folder, or else a bare database file.
tar -xf "$file" -C "$restore" 2>/dev/null || cp "$file" "$restore/dev.db"
if cmp -s "$restore/dev.db" "$CASE/data/dev.db"; then
  ok "good: the backup holds the database unchanged"
else
  bad "good: the backup holds the database unchanged"
fi
if cmp -s "$restore/dev.db-wal" "$CASE/data/dev.db-wal"; then
  ok "good: the backup holds the write-ahead log"
else
  bad "good: the backup holds the write-ahead log"
fi
line_of() { grep -n -m1 "$1" "$CASE/docker.log" | cut -d: -f1; }
stopped="$(line_of '^compose stop$')"
if [ -n "$stopped" ] && [ "$stopped" -lt "$(line_of '^compose run ')" ]; then
  ok "good: stops the server before the copy"
else
  bad "good: stops the server before the copy"
fi

run_case empty good yes
if [ "$status" -eq 0 ] && removed && [ "$(backups)" = 0 ]; then
  ok "empty: resets with no backup file"
else
  bad "empty: exit $status, files: $(backups)"
fi

run_case down-fails down-fails yes
if [ "$status" -ne 0 ] && ! grep -q '^Data reset' <<<"$output"; then
  ok "down-fails: reports the failure"
else
  bad "down-fails: reports the failure (exit $status)"
fi

run_case declined good no
if [ "$status" -eq 0 ] && ! grep -qE '^compose (stop|run|down)' "$CASE/docker.log"; then
  ok "declined: stops, copies and removes nothing"
else
  bad "declined: exit $status"
fi

# The restore command is the indented lines of the guide from "./prototype
# stop" down to the line that names the backup file.
restore_command="$(sed -n '/^### Restore a backup$/,/^## /p' "$root/docs/docker.md" |
  sed -n '/^    \.\/prototype stop/,/< prototype-data-backup-/s/^    //p')"

# The stand-ins for the restore. docker runs the script on the folders of $CASE.
mkdir -p "$work/restore-bin" "$work/driver/better-sqlite3"
cat >"$work/restore-bin/docker" <<'EOF'
#!/usr/bin/env bash
case "$*" in
  info | "compose version") exit 0 ;;
  "compose down") [ "$STOP" != fails ]; exit ;;
esac
script="${!#}"
script="${script//\/app\/data/$CASE/data}"
script="${script//\/app\/seed/$CASE/seed}"
exec sh -c "${script//\/app\/server/$CASE/server}"
EOF
# The part of better-sqlite3 that the guide calls, on the SQLite of node.
cat >"$work/driver/better-sqlite3/index.js" <<'EOF'
const { DatabaseSync } = require('node:sqlite');
module.exports = function Database(file, options = {}) {
  if (!new.target) return new Database(file, options);
  const db = new DatabaseSync(file, { readOnly: Boolean(options.readonly) });
  this.prepare = (sql) => db.prepare(sql);
  this.pragma = (name) => Object.values(db.prepare(`pragma ${name}`).get())[0];
  this.close = () => db.close();
};
EOF
# mv and rm count each step. FAIL_AT fails one step. CUT_AT kills the script
# before one step, as a closed terminal or a stopped container does.
cat >"$work/restore-bin/mv" <<'EOF'
#!/bin/sh
tool="$(basename "$0")"
step=$(($(cat "$CASE/steps") + 1))
echo "$step" >"$CASE/steps"
[ "$step" = "$FAIL_AT" ] && exit 1
[ "$step" = "$CUT_AT" ] && { kill -9 "$PPID"; exit 1; }
exec "/bin/$tool" "$@"
EOF
cp "$work/restore-bin/mv" "$work/restore-bin/rm"
chmod +x "$work/restore-bin"/*

# database FILE ROW TABLE...: each table holds one row with the text ROW.
database() {
  python3 -I - "$@" <<'PY'
import sqlite3, sys
db = sqlite3.connect(sys.argv[1])
for table in sys.argv[3:]:
    db.execute(f"create table {table} (v text)")
    db.execute(f"insert into {table} values (?)", (sys.argv[2],))
db.commit()
PY
}
# saved NAME: sets $CASE with saved data, a seed, and a backup of other data.
saved() {
  export CASE="$work/restore-${1// /-}" STOP="" FAIL_AT="" CUT_AT=""
  mkdir -p "$CASE/data" "$CASE/seed" "$CASE/server" "$CASE/backup"
  cp "$root/prototype" "$CASE/prototype"
  cp -R "$work/driver" "$CASE/server/node_modules"
  database "$CASE/seed/dev.db" seed locations users
  # An internal table of SQLite, which a backup is free to lack.
  python3 -I -c 'import sqlite3,sys; sqlite3.connect(sys.argv[1]).execute("analyze")' "$CASE/seed/dev.db"
  database "$CASE/data/dev.db" saved locations users
  echo 'saved log' >"$CASE/data/dev.db-wal"
  echo 'saved marker' >"$CASE/data/.seed-sha256"
  database "$CASE/backup/dev.db" backup locations users
  echo 'backup marker' >"$CASE/backup/.seed-sha256"
}
# files FOLDER: each file at the top of the folder with its checksum.
files() { (cd "$1" && find . -maxdepth 1 -type f | sort | while read -r f; do shasum "$f"; done); }
data() { files "$CASE/data"; }
pack() { tar -C "$CASE/backup" -cf "$CASE/backup.tar" .; }
restore() {
  local command="${restore_command//prototype-data-backup-<date>-<time>.tar/$CASE/backup.tar}"
  echo 0 >"$CASE/steps"
  output="$(cd "$CASE" && PATH="$work/restore-bin:$PATH" bash -c "$command" 2>&1)"
  status=$?
}
# keeps NAME: the restore fails and each saved file stays as it was.
keeps() {
  if [ -n "$restore_command" ] && [ "$status" -ne 0 ] && [ "$(data)" = "$before" ]; then
    ok "restore, $1: keeps the saved data"
  else
    bad "restore, $1: keeps the saved data (exit $status)"
  fi
}
# holds_backup NAME: the data folder holds the files of the backup only.
holds_backup() {
  if [ "$status" -eq 0 ] && [ "$(data)" = "$(files "$CASE/backup")" ]; then
    ok "restore, $1: the data folder holds the backup and no old log"
  else
    bad "restore, $1: the data folder holds the backup and no old log (exit $status)"
  fi
}

saved good
pack
restore
holds_backup good
if [ -z "$(find "$CASE/data" -mindepth 1 -type d)" ]; then
  ok "restore, good: leaves no work folder"
else
  bad "restore, good: leaves no work folder"
fi

# The rows of this backup are in its write-ahead log only.
saved wal
rm "$CASE/backup/dev.db"
python3 -I - "$CASE/backup/dev.db" <<'PY'
import os, sqlite3, sys
db = sqlite3.connect(sys.argv[1], isolation_level=None)
db.execute("pragma journal_mode = wal")
db.execute("pragma wal_autocheckpoint = 0")
for table in ("locations", "users"):
    db.execute(f"create table {table} (v text)")
    db.execute(f"insert into {table} values ('from the log')")
os._exit(0)  # No close, so no checkpoint.
PY
pack
restore
rows="$(python3 -I -c 'import sqlite3,sys; print(sqlite3.connect(sys.argv[1]).execute("select v from users").fetchone()[0])' "$CASE/data/dev.db" 2>&1)"
if [ "$status" -eq 0 ] && [ "$rows" = "from the log" ]; then
  ok "restore, rows in the write-ahead log: restores them"
else
  bad "restore, rows in the write-ahead log: restores them (exit $status)"
fi

saved stop-fails
pack
before="$(data)"
STOP=fails
restore
keeps "the prototype does not stop"

saved cut
head -c 20000 /dev/urandom >"$CASE/backup/dev.db"
pack
head -c 2048 "$CASE/backup.tar" >"$CASE/cut.tar"
mv "$CASE/cut.tar" "$CASE/backup.tar"
before="$(data)"
restore
keeps "cut archive"

saved no-database
rm "$CASE/backup/dev.db"
pack
before="$(data)"
restore
keeps "archive without a database"

saved damaged
echo 'text, not a database, padded to pass the header read' >"$CASE/backup/dev.db"
pack
before="$(data)"
restore
keeps "damaged database"

saved other-tables
rm "$CASE/backup/dev.db"
database "$CASE/backup/dev.db" backup notes
pack
before="$(data)"
restore
keeps "database without the application tables"

saved one-table-absent
rm "$CASE/backup/dev.db"
database "$CASE/backup/dev.db" backup locations
pack
before="$(data)"
restore
keeps "database without one application table"
if grep -qx 'The backup lacks these tables: users' <<<"$output"; then
  ok "restore, database without one application table: names it"
else
  bad "restore, database without one application table: names it"
fi

# Each step of mv and rm, in turn, fails or is cut off. The data folder then
# holds all of the saved files. After "Backup restored." it holds the files of
# an uninterrupted restore.
# After a cut, the next run puts that state back before it reads its backup.
# $1: the name. The function that $2 names changes the saved data and backup.
sweep() {
  local name="$1" prepare="$2" mode step second restored wanted wrong
  saved "sweep-$name-uninterrupted"
  "$prepare"
  pack
  restore
  restored="$(data)"
  for mode in fail cut cut-twice; do
    wrong=""
    for step in $(seq 1 40); do
      for second in $(seq 1 12); do
        saved "sweep-$name-$mode-$step-$second"
        "$prepare"
        pack
        before="$(data)"
        if [ "$mode" = fail ]; then FAIL_AT="$step"; else CUT_AT="$step"; fi
        restore
        # No step of this number ran, so each earlier step is done.
        [ "$(cat "$CASE/steps")" -ge "$step" ] || break 2
        wanted="$before"
        grep -qx 'Backup restored.' <<<"$output" && wanted="$restored"
        if [ "$mode" != fail ]; then
          # The next run has an empty backup, so it only puts files back.
          : >"$CASE/backup.tar"
          if [ "$mode" = cut-twice ]; then
            CUT_AT="$second"
            restore
          fi
          CUT_AT=""
          restore
        fi
        [ "$(data)" = "$wanted" ] || wrong="$wrong $step"
        [ "$mode" = cut-twice ] || break
      done
    done
    if [ -n "$restore_command" ] && [ "$step" -gt 3 ] && [ -z "$wrong" ]; then
      ok "restore, $name, $mode at each step: database and checksum agree"
    else
      bad "restore, $name, $mode at each step: database and checksum agree (ran $((step - 1)) steps, wrong:$wrong)"
    fi
  done
}
# The check of the database merges its log, so a second file shows that the
# rollback removes what the backup brought.
extra_file() { echo 'part' >"$CASE/backup/dev.db.partial"; }
extra_file_on_bare_data() {
  /bin/rm "$CASE/data/dev.db-wal" "$CASE/data/.seed-sha256"
  extra_file
}
no_new_marker() { /bin/rm "$CASE/backup/.seed-sha256"; }
sweep "saved log and marker" extra_file
sweep "no saved log or marker" extra_file_on_bare_data
sweep "backup without a marker" no_new_marker

echo "passed $pass, failed $fail"
[ "$fail" -eq 0 ]
