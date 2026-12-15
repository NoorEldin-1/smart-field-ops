#!/usr/bin/env bash
# Restores a backup made by backup.sh into DATABASE_URL. Destroys what is there.
# Usage: restore.sh <file.dump.gz | rclone-remote:path/file.dump.gz | latest>
# With "latest", the newest file in BACKUP_REMOTE (or BACKUP_DIR) is used.
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
SRC="${1:?give a backup file, a remote path, or latest}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

if [[ "$SRC" == "latest" ]]; then
  if [[ -n "${BACKUP_REMOTE:-}" ]]; then
    NAME="$(rclone lsf "$BACKUP_REMOTE" --include 'fieldops-*.dump.gz' | sort | tail -n1)"
    [[ -n "$NAME" ]] || { echo "restore: no backup in $BACKUP_REMOTE" >&2; exit 1; }
    rclone copy "$BACKUP_REMOTE/$NAME" "$WORK"
    SRC="$WORK/$NAME"
  else
    SRC="$(ls -1 "$BACKUP_DIR"/fieldops-*.dump.gz 2>/dev/null | sort | tail -n1)"
    [[ -n "$SRC" ]] || { echo "restore: no backup in $BACKUP_DIR" >&2; exit 1; }
  fi
elif [[ "$SRC" == *:* && ! -f "$SRC" ]]; then
  rclone copy "$SRC" "$WORK"
  SRC="$WORK/$(basename "$SRC")"
fi

echo "restore: $SRC -> database"
gunzip -c "$SRC" > "$WORK/db.dump"
pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error -d "$DATABASE_URL" "$WORK/db.dump"
echo "restore: done"
