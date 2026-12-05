#!/usr/bin/env bash
# Puts a backup back into the LIVE system: the database, and the saved files if that backup has them.
# Everything in the live database is replaced. Run ./scripts/check-backup.sh on the backup first.
#
# Usage: ./scripts/restore.sh <backup-folder> <stamp>      (stamp = YYYYMMDD-HHMMSS, printed by backup.sh)
# It asks you to type RESTORE before changing anything. The API is stopped during the restore and
# started again afterwards. The current storage/ folder is kept as storage.before-<time>/.
set -euo pipefail

cd "$(dirname "$0")/.."
DIR="${1:?Give the backup folder}"
STAMP="${2:?Give the backup stamp, for example 20261205-221500}"
DB="$DIR/db-$STAMP.sql.gz"
FILES="$DIR/files-$STAMP.tar.gz"
[ -f "$DB" ] || { echo "No database dump $DB" >&2; exit 1; }

if [ -z "${DB_CONTAINER:-}" ]; then
  if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx 'leave-prod-db-1'; then
    DB_CONTAINER="leave-prod-db-1"
  else
    DB_CONTAINER="leavewebapp-db-1"
  fi
fi
API_CONTAINER="${API_CONTAINER:-leave-prod-api-1}"

echo "This REPLACES everything in the database of $DB_CONTAINER with backup $STAMP."
[ -f "$FILES" ] && echo "It also replaces the storage/ folder (the current one is kept as storage.before-…)."
if [ "${RESTORE_CONFIRM:-}" != "RESTORE" ]; then
  [ -t 0 ] || { echo "No terminal to ask; set RESTORE_CONFIRM=RESTORE to run unattended." >&2; exit 1; }
  read -r -p "Type RESTORE to go on: " answer
  [ "$answer" = "RESTORE" ] || { echo "Nothing was changed."; exit 1; }
fi

STOPPED_API=0
finish() {
  local rc=$?
  if [ "$STOPPED_API" = 1 ]; then docker start "$API_CONTAINER" >/dev/null || echo "Could not start $API_CONTAINER" >&2; fi
  [ "$rc" -eq 0 ] || echo "RESTORE FAILED (exit $rc). Check the database before using the app." >&2
  exit "$rc"
}
trap finish EXIT

if docker ps --format '{{.Names}}' | grep -qx "$API_CONTAINER"; then
  docker stop "$API_CONTAINER" >/dev/null
  STOPPED_API=1
fi

# Drop and recreate the database, then load the dump into it.
docker exec "$DB_CONTAINER" sh -c 'psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 -qc "DROP DATABASE IF EXISTS \"$POSTGRES_DB\" WITH (FORCE)" -qc "CREATE DATABASE \"$POSTGRES_DB\""'
gzip -dc "$DB" | docker exec -i "$DB_CONTAINER" sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -q -v ON_ERROR_STOP=1' >/dev/null
echo "Database restored from $DB."

if [ -f "$FILES" ]; then
  if [ -d storage ]; then mv storage "storage.before-$(date +%Y%m%d-%H%M%S)"; fi
  tar -xzf "$FILES"
  echo "Saved files restored from $FILES."
fi
echo "Restore of $STAMP finished. The API starts again now."
