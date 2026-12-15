# Database backups

`backup.sh` dumps the database (`pg_dump` custom format), gzips it, keeps it in `BACKUP_DIR` and, when
`BACKUP_REMOTE` is set, uploads it with `rclone`. Files older than `BACKUP_KEEP_DAYS` (default 14) are
deleted in both places.

| Variable | Meaning |
| --- | --- |
| `DATABASE_URL` | The database to back up or restore into (required) |
| `BACKUP_DIR` | Local folder for the dumps (default `./backups`) |
| `BACKUP_REMOTE` | An rclone remote and path, for example `r2:fieldops-backups` or `workstation:/srv/backups` |
| `BACKUP_KEEP_DAYS` | Days to keep (default 14) |

The remote is chosen by configuring rclone on the server (`rclone config`): Cloudflare R2 as an S3
remote, or the Saudi workstation over SFTP. Nothing in this repository holds the credentials.

## Every night

```cron
30 2 * * * cd /opt/fieldops && set -a && . ./.env && set +a && ops/backup/backup.sh >> /var/log/fieldops-backup.log 2>&1
```

Run it on the host or inside a `postgres:16` container so `pg_dump` matches the server's major version.

## Restore

```bash
# Stop the API first so nothing writes during the restore.
docker compose stop api
DATABASE_URL=... ops/backup/restore.sh latest                # newest dump (remote if set, else local)
DATABASE_URL=... ops/backup/restore.sh backups/fieldops-20270101T023000Z.dump.gz
docker compose start api
```

`restore.sh` replaces the tables it restores. The monthly `backup-restore-test` workflow proves the
round trip: it seeds a database, backs it up, restores into an empty one and checks the counts.
