#!/usr/bin/env bash
# Backup of the database and the saved files (form PDFs, signatures), and optionally the secrets.
# Modeled on document-routing's scripts/backup.sh, without its ledger parts.
#
# Usage: ./scripts/backup.sh [backup-folder] [--secrets]      (default folder: ./backups)
#   (no option)  database dump + storage/ folder
#   --secrets    also .env and the secrets/ folder (Gmail / Drive tokens), as ONE encrypted file
#                (AES-256, passphrase from BACKUP_PASSPHRASE or typed). Nothing secret is written unencrypted.
#                Keep the passphrase in a password manager: without it the file cannot be opened.
#
# Keep the backup folder on a different disk, and copy it off the machine (nightly-backup.sh does).
# Check a backup with ./scripts/check-backup.sh <folder> <stamp>.
set -euo pipefail

cd "$(dirname "$0")/.."
DEST="./backups"
WITH_SECRETS=0
for arg in "$@"; do
  case "$arg" in
    --secrets) WITH_SECRETS=1 ;;
    -*) echo "Unknown option: $arg" >&2; exit 2 ;;
    *) DEST="$arg" ;;
  esac
done
KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(date +%Y%m%d-%H%M%S)"

if [ "$WITH_SECRETS" = 1 ] && [ -z "${BACKUP_PASSPHRASE:-}" ]; then
  if [ -t 0 ]; then
    echo "Choose a passphrase of at least 12 characters. Nothing appears on screen while you type."
    read -r -s -p "Backup passphrase: " BACKUP_PASSPHRASE; echo
    read -r -s -p "Type it again: " again; echo
    [ "$BACKUP_PASSPHRASE" = "$again" ] || { echo "The two passphrases differ. Nothing was written." >&2; exit 1; }
    unset again
  else
    echo "--secrets needs BACKUP_PASSPHRASE (no terminal to ask). Nothing was written." >&2
    exit 1
  fi
fi
if [ "$WITH_SECRETS" = 1 ] && [ "${#BACKUP_PASSPHRASE}" -lt 12 ]; then
  echo "The passphrase must be at least 12 characters. Nothing was written." >&2
  exit 1
fi
export BACKUP_PASSPHRASE="${BACKUP_PASSPHRASE:-}"

# Which database container? DB_CONTAINER if given; else the production one when running, else development.
if [ -z "${DB_CONTAINER:-}" ]; then
  if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx 'leave-prod-db-1'; then
    DB_CONTAINER="leave-prod-db-1"
  else
    DB_CONTAINER="leavewebapp-db-1"
  fi
fi
echo "Backing up database container: $DB_CONTAINER"
mkdir -p "$DEST"

# Every file is written under a temporary name and renamed only after it is checked,
# so a failed run never leaves a file that looks like a good backup.
PARTS=""
cleanup() {
  local rc=$?
  for p in $PARTS; do rm -f "$p"; done
  [ "$rc" -eq 0 ] || echo "BACKUP FAILED (exit $rc). Unfinished files were removed." >&2
  exit "$rc"
}
trap cleanup EXIT

# ---- Database
PART="$DEST/db-$STAMP.sql.gz.part"; PARTS="$PARTS $PART"
docker exec "$DB_CONTAINER" sh -c 'pg_dump -U "$POSTGRES_USER" --no-owner "$POSTGRES_DB"' | gzip > "$PART"
gzip -t "$PART"
[ "$(gzip -dc "$PART" | wc -c)" -gt 1000 ] || { echo "Database dump looks empty" >&2; exit 1; }
mv "$PART" "$DEST/db-$STAMP.sql.gz"

# ---- Saved files (local storage)
if [ -d storage ]; then
  PART="$DEST/files-$STAMP.tar.gz.part"; PARTS="$PARTS $PART"
  tar -czf "$PART" storage
  tar -tzf "$PART" >/dev/null
  mv "$PART" "$DEST/files-$STAMP.tar.gz"
fi

# ---- Secrets (encrypted, one file)
if [ "$WITH_SECRETS" = 1 ]; then
  [ -f .env ] || { echo "No .env found to back up" >&2; exit 1; }
  ITEMS=".env"
  [ -d secrets ] && ITEMS="$ITEMS secrets"
  PART="$DEST/secrets-$STAMP.tar.gz.enc.part"; PARTS="$PARTS $PART"
  # shellcheck disable=SC2086
  tar -czf - $ITEMS | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:BACKUP_PASSPHRASE -out "$PART"
  [ "$(openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass env:BACKUP_PASSPHRASE -in "$PART" | tar -tzf - | wc -l)" -gt 0 ] \
    || { echo "The encrypted secrets file could not be read back" >&2; exit 1; }
  chmod 600 "$PART"
  mv "$PART" "$DEST/secrets-$STAMP.tar.gz.enc"
fi

find "$DEST" -maxdepth 1 -type f \( -name 'db-*.sql.gz' -o -name 'files-*.tar.gz' -o -name 'secrets-*.tar.gz.enc' \) -mtime +"$KEEP_DAYS" -delete

echo "Backup written to $DEST (stamp $STAMP)."
[ "$WITH_SECRETS" = 1 ] || echo "Not included: .env and secrets/ (add --secrets; needs a passphrase)."
echo "Check it with: ./scripts/check-backup.sh $DEST $STAMP"
