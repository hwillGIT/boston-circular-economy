#!/usr/bin/env bash
# Checks that ./prototype reset-data removes data only after a good backup.
#   scripts/check-reset-data.sh [tree]
# Also runs the restore command of docs/docker.md, as the guide prints it.
# The docker on PATH is a stand-in that works on a temporary folder.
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

# The restore command is the indented lines of the guide from "docker compose
# run" down to the line that names the backup file.
restore_command="$(sed -n '/^### Restore a backup$/,/^## /p' "$root/docs/docker.md" |
  sed -n '/^    docker compose run /,/< prototype-data-backup-/s/^    //p')"

# The stand-ins for the restore: docker runs the script on $CASE, node rejects
# a database that says "damaged", and cp and mv fail on request.
mkdir -p "$work/restore-bin"
cat >"$work/restore-bin/docker" <<'EOF'
#!/usr/bin/env bash
script="${!#}"
script="${script//\/app\/data/$CASE/data}"
exec sh -c "${script//\/app\/server/$CASE/server}"
EOF
cat >"$work/restore-bin/node" <<'EOF'
#!/bin/sh
! grep -q damaged "$CASE/data/.restore/dev.db"
EOF
# FAILS names the new file whose move or copy into the data folder fails.
cat >"$work/restore-bin/mv" <<'EOF'
#!/bin/sh
case "$FAILS:$1" in
  database:.restore/dev.db | marker:.restore/.seed-sha256) exit 1 ;;
esac
exec /bin/mv "$@"
EOF
cat >"$work/restore-bin/cp" <<'EOF'
#!/bin/sh
for last; do :; done
[ -n "$FAILS" ] && [ "$last" = "$CASE/data/" ] && exit 1
exec /bin/cp "$@"
EOF
chmod +x "$work/restore-bin"/*

# saved NAME: sets $CASE with saved data, and a backup of other data.
saved() {
  export CASE="$work/restore-$1" FAILS=""
  mkdir -p "$CASE/data" "$CASE/server" "$CASE/backup"
  echo 'saved rows' >"$CASE/data/dev.db"
  echo 'saved log' >"$CASE/data/dev.db-wal"
  echo 'saved marker' >"$CASE/data/.seed-sha256"
  echo 'backup rows' >"$CASE/backup/dev.db"
  echo 'backup marker' >"$CASE/backup/.seed-sha256"
}
# Lists each file of the data folder with its content.
data() { (cd "$CASE/data" && find . -type f | sort | xargs grep -H .); }
pack() { tar -C "$CASE/backup" -cf "$CASE/backup.tar" .; }
restore() {
  local command="${restore_command//prototype-data-backup-<date>-<time>.tar/$CASE/backup.tar}"
  before="$(data)"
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

saved good
pack
restore
if [ "$status" -eq 0 ] && [ "$(data)" = "$(printf './.seed-sha256:backup marker\n./dev.db:backup rows')" ]; then
  ok "restore, good: the data folder holds the backup and no old log"
else
  bad "restore, good: the data folder holds the backup and no old log (exit $status)"
fi
if [ -z "$(find "$CASE/data" -mindepth 1 -type d)" ]; then
  ok "restore, good: leaves no work folder"
else
  bad "restore, good: leaves no work folder"
fi

saved cut
head -c 700 /dev/urandom >"$CASE/backup/dev.db"
pack
head -c 1200 "$CASE/backup.tar" >"$CASE/cut.tar"
mv "$CASE/cut.tar" "$CASE/backup.tar"
restore
keeps "cut archive"

saved no-database
rm "$CASE/backup/dev.db"
pack
restore
keeps "archive without a database"

saved damaged
echo 'damaged rows' >"$CASE/backup/dev.db"
pack
restore
keeps "damaged database"

saved database-fails
pack
FAILS=database
restore
keeps "the new database cannot be placed"

saved marker-fails
pack
FAILS=marker
restore
keeps "a later file cannot be placed"

# A restore that is cut off leaves the saved files in .previous.
saved cut-off
pack
before="$(data)"
mkdir "$CASE/data/.previous"
mv "$CASE/data/dev.db" "$CASE/data/dev.db-wal" "$CASE/data/.previous/"
echo 'part' >"$CASE/data/dev.db"
: >"$CASE/backup.tar"
expected="$before"
restore
before="$expected"
keeps "run after a cut-off restore"

echo "passed $pass, failed $fail"
[ "$fail" -eq 0 ]
