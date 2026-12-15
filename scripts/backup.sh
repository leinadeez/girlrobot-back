#!/usr/bin/env bash
# Backs up MongoDB, uploads/ and .env to an encrypted restic repository.
#
# Config lives in .env.backup (gitignored) — see scripts/backup.env.example.
# Meant to be run daily by cron / a systemd timer, from anywhere:
#   0 4 * * * /path/to/girlrobot-back/scripts/backup.sh >> /var/log/girlrobot-backup.log 2>&1
#
# Two kinds of snapshot are created per run, told apart by tag:
#   girlrobot-db     the mongodump archive (stored as /mongo.archive.gz)
#   girlrobot-files  uploads/ and .env

set -euo pipefail

# cron runs with a minimal PATH
export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:$PATH"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ ! -f .env.backup ]]; then
  echo "Missing $ROOT/.env.backup — copy scripts/backup.env.example and fill it in." >&2
  exit 1
fi
set -a
# shellcheck disable=SC1091
source .env.backup
set +a

: "${RESTIC_REPOSITORY:?Set RESTIC_REPOSITORY in .env.backup}"
: "${RESTIC_PASSWORD_FILE:?Set RESTIC_PASSWORD_FILE in .env.backup}"

# Optional dead-man's-switch (e.g. healthchecks.io). If the URL is set, we ping
# it on success and on failure; if the script never runs at all, the service
# notices the missing ping.
ping_health() {
  [[ -n "${HEALTHCHECK_URL:-}" ]] && curl -fsS -m 10 --retry 3 "${HEALTHCHECK_URL}${1:-}" > /dev/null || true
}

DUMP="$(mktemp)"
cleanup() { rm -f "$DUMP"; }
on_error() { echo "Backup FAILED (line $1)" >&2; ping_health "/fail"; }
trap cleanup EXIT
trap 'on_error $LINENO' ERR

echo "== $(date -Iseconds) backup start =="
ping_health "/start"

echo "[1/4] Dumping MongoDB..."
# -T: no TTY (needed under cron). The dump is a single gzip-compressed stream.
docker compose exec -T mongo mongodump --archive --gzip --db girlrobot > "$DUMP"
# Never snapshot a truncated or empty dump.
[[ -s "$DUMP" ]] || { echo "mongodump produced an empty file" >&2; exit 1; }
gzip -t "$DUMP"

echo "[2/4] Backing up database dump..."
restic backup --stdin --stdin-filename mongo.archive.gz --tag girlrobot-db < "$DUMP"

echo "[3/4] Backing up uploads and .env..."
restic backup --tag girlrobot-files uploads .env

echo "[4/4] Pruning old snapshots..."
restic forget --group-by tags --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune

# Once a week (Sundays), verify the repository and re-read a slice of the data.
if [[ "$(date +%u)" == "7" ]]; then
  echo "Weekly integrity check..."
  restic check --read-data-subset=10%
fi

ping_health
echo "== $(date -Iseconds) backup done =="
