#!/usr/bin/env bash
# Checks that ./prototype reset-data removes data only after a good backup.
#   scripts/check-reset-data.sh [tree]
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

echo "passed $pass, failed $fail"
[ "$fail" -eq 0 ]
