#!/usr/bin/env bash
# Restore a backup made by ops/backup.sh. Overwrites the tables in the jobtrail database.
#   ops/restore.sh ~/backups/jobtrail-2026-12-01_0330.sql.gz
set -euo pipefail

cd "$(dirname "$0")/.."
file="${1:?usage: ops/restore.sh <backup.sql.gz>}"
DB_NAME="${DB_NAME:-jobtrail}"
[[ -f "$file" ]] || { echo "no such file: $file" >&2; exit 1; }
gunzip -t "$file" # fail early on a corrupt archive

if [[ "${FORCE:-}" != "1" ]]; then
  read -r -p "Replace the '$DB_NAME' database with $(basename "$file")? [y/N] " answer
  [[ "$answer" == "y" ]] || { echo "aborted"; exit 1; }
fi

gunzip -c "$file" |
  docker compose exec -T db sh -c "mariadb -uroot -p\"\$MARIADB_ROOT_PASSWORD\" $DB_NAME"
echo "restored $DB_NAME from $file"
