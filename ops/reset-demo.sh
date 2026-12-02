#!/usr/bin/env bash
# Put the demo account back to its seeded state (visitors can change it all day).
# Cron (crontab -e):  0 3 * * * ~/jobtrail/ops/reset-demo.sh >> ~/seed.log 2>&1
set -euo pipefail

cd "$(dirname "$0")/.."
echo "$(date -Is) resetting demo account"
docker compose exec -T api node dist/db/seed.js
