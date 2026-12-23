#!/bin/sh
# Seed the data volume on first start only. Later starts keep it.
# A new seed prints a notice. It never replaces saved data.
# Each fault exits 1 and names the fix.
#   APP_DIR: the image folder. Defaults to /app.
set -e
APP_DIR="${APP_DIR:-/app}"
DB_PATH="${SQLITE_PATH:-$APP_DIR/data/dev.db}"
# The guard below changes folder, so it takes the full path.
case "$DB_PATH" in /*) ;; *) DB_PATH="$PWD/$DB_PATH" ;; esac
DATA_DIR="$(dirname "$DB_PATH")"
SEED="$APP_DIR/seed/dev.db"

stop() {
  printf '%s\n' "$@" >&2
  exit 1
}
RESET="Fix: run ./prototype reset-data. It backs up the data first."

[ -s "$SEED" ] && [ -s "$SEED.sha256" ] ||
  stop "The image holds no seed data." "Fix: build it again with ./prototype start."
mkdir -p "$DATA_DIR" 2>/dev/null && [ -w "$DATA_DIR" ] ||
  stop "The data folder $DATA_DIR cannot be written." "$RESET"
SEED_SHA="$(cat "$SEED.sha256")"
if [ -f "$SEED.warning" ]; then cat "$SEED.warning"; fi

if [ ! -f "$DB_PATH" ]; then
  # SQLite would replay an old log into the new copy of the seed.
  [ ! -s "$DB_PATH-wal" ] ||
    stop "A write-ahead log is in the data folder without its database." "$RESET"
  # The copy takes its real name only when it is whole.
  part="$DB_PATH.partial"
  rm -f "$part"
  cp "$SEED" "$part" && chmod u+w "$part" && mv "$part" "$DB_PATH" || {
    rm -f "$part"
    stop "The seed data could not be copied to $DB_PATH." \
      "Fix: free disk space, then start again."
  }
  echo "$SEED_SHA" > "$DATA_DIR/.seed-sha256"
  echo "Seeded listing data at $DB_PATH"
else
  [ -w "$DB_PATH" ] || stop "The saved data at $DB_PATH cannot be written." "$RESET"
  OLD_SHA="$(cat "$DATA_DIR/.seed-sha256" 2>/dev/null || echo none)"
  if [ "$OLD_SHA" != "$SEED_SHA" ]; then
    echo "Notice: this image carries new seed data."
    echo "Your saved data was kept. To use the new seed, run:"
    echo "  ./prototype reset-data"
  fi
fi

# Data guard: the server starts only on a database that it can read.
# Run from server/, so Node finds packages in server/node_modules too.
(cd "$APP_DIR/server" && node -e "
const fail = (why) => {
  console.error(why);
  console.error(process.argv[2]);
  process.exit(1);
};
let Database;
try {
  Database = require('better-sqlite3');
  new Database(':memory:').close();
} catch (error) {
  console.error('The database library cannot start: ' + error.message);
  console.error('Fix: build the image again with ./prototype start. Keep your data.');
  process.exit(1);
}
try {
  const db = new Database(process.argv[1], { readonly: true });
  if (db.pragma('quick_check', { simple: true }) !== 'ok') fail('The saved data is damaged.');
  const t = db.prepare(\"select name from sqlite_master where type='table' and name='locations'\").get();
  if (!t) fail('Saved data has the wrong layout: no locations table.');
} catch (error) {
  fail('The saved data cannot be read: ' + error.message + '.');
}
" "$DB_PATH" "$RESET") || exit 1
exec "$@"
