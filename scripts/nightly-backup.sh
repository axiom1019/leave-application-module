#!/usr/bin/env bash
# The scheduled (unattended) backup, started every weekday night by scripts/schedule-backup.sh.
# It runs a full backup (database, saved files, encrypted secrets), checks it, and copies it to a second
# place. Modeled on document-routing's. Settings (all optional) come from scripts/backup.conf:
#   BACKUP_DIR              where backups are written            (default: ~/leave-backups)
#   BACKUP_COPY_TO          a second place on ANOTHER disk or the NAS, for example /Volumes/Backup/leave
#   BACKUP_PASSPHRASE_FILE  file holding the passphrase           (default: ~/.leave-backup-pass, chmod 600)
# Everything is written to <BACKUP_DIR>/backup.log. A failed night shows "BACKUP FAILED" there.
set -euo pipefail

# Scheduled jobs start with an almost empty PATH; add the usual places of docker, openssl and rsync.
export PATH="${PATH:-/usr/bin:/bin}:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"
cd "$(dirname "$0")/.."
# shellcheck disable=SC1091
[ -f scripts/backup.conf ] && . scripts/backup.conf

BACKUP_DIR="${BACKUP_DIR:-$HOME/leave-backups}"
PASS_FILE="${BACKUP_PASSPHRASE_FILE:-$HOME/.leave-backup-pass}"
mkdir -p "$BACKUP_DIR"
LOG="$BACKUP_DIR/backup.log"
exec >>"$LOG" 2>&1
echo
echo "===== $(date '+%Y-%m-%d %H:%M:%S') nightly backup ====="

fail() { echo "BACKUP FAILED: $*"; exit 1; }

[ -f "$PASS_FILE" ] || fail "passphrase file $PASS_FILE not found. Create it once (docs/deploy.md, Backups)."
perms="$(ls -l "$PASS_FILE" | cut -c5-10)"
[ "$perms" = "------" ] || fail "$PASS_FILE can be read by other users. Run: chmod 600 $PASS_FILE"
[ -s "$PASS_FILE" ] || fail "$PASS_FILE is empty."
BACKUP_PASSPHRASE="$(cat "$PASS_FILE")"
export BACKUP_PASSPHRASE

docker info >/dev/null 2>&1 || fail "Docker is not running. Start Docker and keep it running."

OUT="$(./scripts/backup.sh "$BACKUP_DIR" --secrets 2>&1)" || { echo "$OUT"; fail "backup.sh stopped (see above)."; }
echo "$OUT"
STAMP="$(printf '%s\n' "$OUT" | sed -n 's/.*(stamp \([0-9]\{8\}-[0-9]\{6\}\)).*/\1/p' | tail -1)"
[ -n "$STAMP" ] || fail "could not find the backup stamp in the output."

./scripts/check-backup.sh "$BACKUP_DIR" "$STAMP" || fail "check-backup.sh found problems in $STAMP."

if [ -n "${BACKUP_COPY_TO:-}" ]; then
  if [ -d "$BACKUP_COPY_TO" ]; then
    rsync -a "$BACKUP_DIR"/*-"$STAMP".* "$BACKUP_COPY_TO"/ || fail "copy to $BACKUP_COPY_TO failed."
    echo "Copied $STAMP to $BACKUP_COPY_TO"
  else
    fail "BACKUP_COPY_TO=$BACKUP_COPY_TO is not available (disk not connected?). The backup itself is in $BACKUP_DIR."
  fi
else
  echo "WARNING: BACKUP_COPY_TO is not set, so this backup exists only on this machine."
fi
echo "Nightly backup $STAMP finished OK."
