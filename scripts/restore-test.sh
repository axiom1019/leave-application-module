#!/usr/bin/env bash
# Proves a database backup can be restored, WITHOUT touching the live database: it restores into a
# throwaway database, counts the applications and staff, then drops it. Modeled on document-routing's.
# Usage: ./scripts/restore-test.sh backups/db-YYYYMMDD-HHMMSS.sql.gz
set -euo pipefail

BACKUP="${1:?Give the path of a db-*.sql.gz backup file}"
if [ -z "${DB_CONTAINER:-}" ]; then
  if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx 'leave-prod-db-1'; then
    DB_CONTAINER="leave-prod-db-1"
  else
    DB_CONTAINER="leavewebapp-db-1"
  fi
fi
SCRATCH="restore_check_$$"

[ -f "$BACKUP" ] || { echo "File not found: $BACKUP" >&2; exit 1; }

cleanup() {
  docker exec "$DB_CONTAINER" sh -c "psql -U \"\$POSTGRES_USER\" -d postgres -qc 'DROP DATABASE IF EXISTS $SCRATCH'" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker exec "$DB_CONTAINER" sh -c "psql -U \"\$POSTGRES_USER\" -d postgres -qc 'CREATE DATABASE $SCRATCH'"
gzip -dc "$BACKUP" | docker exec -i "$DB_CONTAINER" sh -c "psql -U \"\$POSTGRES_USER\" -d $SCRATCH -q -v ON_ERROR_STOP=1" >/dev/null

count() {
  docker exec "$DB_CONTAINER" sh -c "psql -U \"\$POSTGRES_USER\" -d $SCRATCH -tAc 'SELECT count(*) FROM $1'"
}
echo "Restore OK: the backup contains $(count applications) application(s) and $(count employees) staff. The live database was not touched."
