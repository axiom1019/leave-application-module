#!/usr/bin/env bash
# Turns the nightly backup on or off, on macOS (launchd) and Linux (cron). Modeled on document-routing's.
#
# Usage: ./scripts/schedule-backup.sh install   start the nightly backup (Monday to Friday at 22:30)
#        ./scripts/schedule-backup.sh status    show whether it is on, and the last lines of the log
#        ./scripts/schedule-backup.sh remove    stop it
# Change the time with BACKUP_HOUR and BACKUP_MINUTE, for example: BACKUP_HOUR=23 ./scripts/schedule-backup.sh install
set -euo pipefail

cd "$(dirname "$0")/.."
PROJECT="$(pwd)"
JOB="$PROJECT/scripts/nightly-backup.sh"
HOUR="${BACKUP_HOUR:-22}"
MINUTE="${BACKUP_MINUTE:-30}"
LABEL="ph.gov.dhsud.leave.nightly-backup"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
MARK="# dhsud-leave nightly backup"
# shellcheck disable=SC1091
[ -f scripts/backup.conf ] && . scripts/backup.conf
LOG="${BACKUP_DIR:-$HOME/leave-backups}/backup.log"

case "$(uname -s)" in
  Darwin) OS=mac ;;
  Linux) OS=linux ;;
  *) echo "Only macOS and Linux are supported." >&2; exit 1 ;;
esac

install_mac() {
  mkdir -p "$HOME/Library/LaunchAgents"
  {
    echo '<?xml version="1.0" encoding="UTF-8"?>'
    echo '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">'
    echo '<plist version="1.0"><dict>'
    echo "  <key>Label</key><string>$LABEL</string>"
    echo "  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$JOB</string></array>"
    echo '  <key>StartCalendarInterval</key><array>'
    for day in 1 2 3 4 5; do
      echo "    <dict><key>Weekday</key><integer>$day</integer><key>Hour</key><integer>$HOUR</integer><key>Minute</key><integer>$MINUTE</integer></dict>"
    done
    echo '  </array>'
    echo "  <key>WorkingDirectory</key><string>$PROJECT</string>"
    echo '</dict></plist>'
  } > "$PLIST"
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$PLIST"
  echo "Nightly backup is ON (Monday to Friday at $(printf '%02d:%02d' "$HOUR" "$MINUTE"))."
}

remove_mac() {
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  rm -f "$PLIST"
  echo "Nightly backup is OFF."
}

status_mac() {
  if launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then echo "Nightly backup is ON ($PLIST)."; else echo "Nightly backup is OFF."; fi
}

install_linux() {
  local line="$MINUTE $HOUR * * 1-5 /bin/bash $JOB $MARK"
  ( crontab -l 2>/dev/null | grep -vF "$MARK" || true; echo "$line" ) | crontab -
  echo "Nightly backup is ON (Monday to Friday at $(printf '%02d:%02d' "$HOUR" "$MINUTE"))."
}

remove_linux() {
  ( crontab -l 2>/dev/null | grep -vF "$MARK" || true ) | crontab -
  echo "Nightly backup is OFF."
}

status_linux() {
  if crontab -l 2>/dev/null | grep -qF "$MARK"; then echo "Nightly backup is ON:"; crontab -l | grep -F "$MARK"; else echo "Nightly backup is OFF."; fi
}

case "${1:-}" in
  install)
    [ -f "${BACKUP_PASSPHRASE_FILE:-$HOME/.leave-backup-pass}" ] || echo "Note: the passphrase file does not exist yet, so the first night will fail until you create it."
    chmod +x "$JOB"
    "install_$OS" ;;
  remove) "remove_$OS" ;;
  status)
    "status_$OS"
    if [ -f "$LOG" ]; then echo "--- last lines of $LOG"; tail -5 "$LOG"; else echo "No backup log yet ($LOG)."; fi ;;
  *) echo "Usage: $0 install | status | remove" >&2; exit 2 ;;
esac
