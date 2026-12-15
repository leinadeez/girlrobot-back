#!/usr/bin/env bash
# Restores from the restic repository created by backup.sh.
#
#   restore.sh list                          show snapshots
#   restore.sh files <snapshot> <target>     extract uploads/ and .env into <target>
#   restore.sh dump  <snapshot> <out-file>   extract the raw mongodump archive
#   restore.sh db    <snapshot>              load the dump into the running mongo
#                                            service (REPLACES existing data)
#
# <snapshot> is an id from `list`, or "latest". For `files`, "latest" means the
# newest girlrobot-files snapshot; for `dump`/`db`, the newest girlrobot-db one.
# Nothing here overwrites live files: `files` writes only inside <target>.

set -euo pipefail
export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:$PATH"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

[[ -f .env.backup ]] || { echo "Missing $ROOT/.env.backup" >&2; exit 1; }
set -a
# shellcheck disable=SC1091
source .env.backup
set +a
: "${RESTIC_REPOSITORY:?Set RESTIC_REPOSITORY in .env.backup}"
: "${RESTIC_PASSWORD_FILE:?Set RESTIC_PASSWORD_FILE in .env.backup}"

usage() { sed -n '2,13p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 1; }

cmd="${1:-}"
case "$cmd" in
  list)
    restic snapshots
    ;;

  files)
    snap="${2:-}"; target="${3:-}"
    [[ -n "$snap" && -n "$target" ]] || usage
    [[ -e "$target" && -n "$(ls -A "$target" 2>/dev/null)" ]] && { echo "$target is not empty" >&2; exit 1; }
    restic restore "$snap" --tag girlrobot-files --target "$target"
    # Depending on the restic version, files land directly in <target> or nested
    # under their original absolute path, so report where they actually are.
    echo "Restored. Found:"
    find "$target" \( -name uploads -type d -o -name .env -type f \) -prune -print
    ;;

  dump)
    snap="${2:-}"; out="${3:-}"
    [[ -n "$snap" && -n "$out" ]] || usage
    [[ -e "$out" ]] && { echo "$out already exists" >&2; exit 1; }
    restic dump "$snap" --tag girlrobot-db /mongo.archive.gz > "$out"
    gzip -t "$out"
    echo "Wrote $out"
    ;;

  db)
    snap="${2:-}"
    [[ -n "$snap" ]] || usage
    echo "This will REPLACE the data in the 'mongo' compose service with snapshot '$snap'."
    read -r -p "Type 'restore' to continue: " answer
    [[ "$answer" == "restore" ]] || { echo "Aborted."; exit 1; }
    restic dump "$snap" --tag girlrobot-db /mongo.archive.gz \
      | docker compose exec -T mongo mongorestore --archive --gzip --drop
    echo "Database restored."
    ;;

  *)
    usage
    ;;
esac
