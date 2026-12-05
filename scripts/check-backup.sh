#!/usr/bin/env bash
# Checks one backup made by scripts/backup.sh, WITHOUT touching the live system. Modeled on
# document-routing's. Usage: ./scripts/check-backup.sh <backup-folder> <stamp>
#   - database: restored into a throwaway database and counted (restore-test.sh), then dropped
#   - files: the archive is opened and listed
#   - secrets: opened with the passphrase (BACKUP_PASSPHRASE or typed) and listed only
set -euo pipefail

cd "$(dirname "$0")/.."
DIR="${1:?Give the backup folder}"
STAMP="${2:?Give the backup stamp, for example 20261205-221500}"
PROBLEMS=0
ok() { echo "  OK   $*"; }
bad() { echo "  FAIL $*"; PROBLEMS=$((PROBLEMS + 1)); }

echo "Checking backup $STAMP in $DIR"
DB="$DIR/db-$STAMP.sql.gz"
if [ -f "$DB" ]; then
  LOG="$(mktemp)"
  if ./scripts/restore-test.sh "$DB" >"$LOG" 2>&1; then ok "database: $(tail -1 "$LOG")"; else bad "database restore failed: $(tail -1 "$LOG")"; fi
  rm -f "$LOG"
else
  bad "database dump missing ($DB)"
fi

FILES="$DIR/files-$STAMP.tar.gz"
if [ -f "$FILES" ]; then
  if tar -tzf "$FILES" >/dev/null 2>&1; then ok "saved files: $(tar -tzf "$FILES" | wc -l | tr -d ' ') entries"; else bad "saved files archive is damaged"; fi
else
  echo "  --   no saved files in this backup (no storage/ folder then)"
fi

SECRETS="$DIR/secrets-$STAMP.tar.gz.enc"
if [ -f "$SECRETS" ]; then
  if [ -z "${BACKUP_PASSPHRASE:-}" ] && [ -t 0 ]; then
    read -r -s -p "Backup passphrase: " BACKUP_PASSPHRASE; echo
  fi
  if [ -n "${BACKUP_PASSPHRASE:-}" ]; then
    export BACKUP_PASSPHRASE
    if list="$(openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass env:BACKUP_PASSPHRASE -in "$SECRETS" 2>/dev/null | tar -tzf - 2>/dev/null)" && printf '%s\n' "$list" | grep -q '^\.env$'; then
      ok "secrets: opens with the passphrase, .env present"
    else
      bad "secrets file does not open with this passphrase (or is damaged)"
    fi
  else
    bad "secrets: BACKUP_PASSPHRASE not set"
  fi
else
  echo "  --   no secrets file in this backup (made without --secrets)"
fi

if [ "$PROBLEMS" -eq 0 ]; then echo "Backup $STAMP checks out."; else echo "$PROBLEMS problem(s) found in backup $STAMP." >&2; exit 1; fi
