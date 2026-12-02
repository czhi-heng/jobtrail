#!/usr/bin/env bash
# Daily MariaDB backup with local rotation.
#   ops/backup.sh                 → ~/backups/jobtrail-YYYY-MM-DD_HHMM.sql.gz, keeps 7 days
#   BACKUP_DIR=/mnt/b KEEP_DAYS=14 ops/backup.sh
# Optional off-site copy: set S3_URI=s3://bucket/jobtrail (needs the AWS CLI and an instance role).
# Cron (crontab -e):  30 3 * * * ~/jobtrail/ops/backup.sh >> ~/backup.log 2>&1
set -euo pipefail

cd "$(dirname "$0")/.."
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups}"
KEEP_DAYS="${KEEP_DAYS:-7}"
DB_NAME="${DB_NAME:-jobtrail}"
mkdir -p "$BACKUP_DIR"

file="$BACKUP_DIR/jobtrail-$(date +%F_%H%M).sql.gz"
tmp="$file.partial"
trap 'rm -f "$tmp"' EXIT

# --single-transaction: a consistent snapshot of InnoDB tables without locking the app out.
docker compose exec -T db sh -c \
  "mariadb-dump -uroot -p\"\$MARIADB_ROOT_PASSWORD\" --single-transaction --routines --triggers $DB_NAME" |
  gzip >"$tmp"

# pipefail catches a failed dump; also refuse a dump that didn't finish.
if ! gunzip -c "$tmp" | tail -n 1 | grep -q 'Dump completed'; then
  echo "$(date -Is) backup FAILED: dump incomplete" >&2
  exit 1
fi
mv "$tmp" "$file"
echo "$(date -Is) backup ok: $file ($(du -h "$file" | cut -f1))"

if [[ -n "${S3_URI:-}" ]]; then
  aws s3 cp --only-show-errors "$file" "$S3_URI/$(basename "$file")"
  echo "$(date -Is) copied to $S3_URI"
fi

find "$BACKUP_DIR" -name 'jobtrail-*.sql.gz' -mtime +"$KEEP_DAYS" -print -delete
