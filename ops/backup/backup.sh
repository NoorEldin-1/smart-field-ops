#!/usr/bin/env bash
# Nightly database backup: pg_dump (custom format) -> gzip -> rclone remote; keeps BACKUP_KEEP_DAYS.
# Env: DATABASE_URL (required), BACKUP_REMOTE (rclone remote:path, optional), BACKUP_DIR (default ./backups),
#      BACKUP_KEEP_DAYS (default 14).
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP="${BACKUP_KEEP_DAYS:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$BACKUP_DIR/fieldops-$STAMP.dump.gz"

mkdir -p "$BACKUP_DIR"
pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" | gzip -9 > "$FILE.part"
mv "$FILE.part" "$FILE"
echo "backup: wrote $FILE ($(du -h "$FILE" | cut -f1))"

# Local copies older than KEEP days go.
find "$BACKUP_DIR" -name 'fieldops-*.dump.gz' -mtime +"$KEEP" -print -delete

if [[ -n "${BACKUP_REMOTE:-}" ]]; then
  rclone copy "$FILE" "$BACKUP_REMOTE" --no-traverse
  rclone delete "$BACKUP_REMOTE" --min-age "${KEEP}d" --include 'fieldops-*.dump.gz'
  echo "backup: uploaded to $BACKUP_REMOTE, kept $KEEP days"
else
  echo "backup: BACKUP_REMOTE not set, kept the file on this machine only"
fi
