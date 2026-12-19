#!/bin/sh
# Copies the shared scripts out of the running site, and deletes copies before they are 14 days
# old, the longest PRIVACY.md lets a deleted script live on. Towns are not copied: they last an
# evening. Run daily from cron on the server, and copy BACKUP_DIR somewhere else.
set -eu
cd "$(dirname "$0")/.."
if [ -f .env ]; then
  set -a
  . ./.env
  set +a
fi
backups=${BACKUP_DIR:-./backups}
file="$backups/library-$(date +%F).db"

mkdir -p "$backups"
chmod 700 "$backups"
# Old copies go first, so a copy that fails, on a full disk say, never keeps them. Older than 13
# whole days, so that nothing is ever kept past 14.
find "$backups" -name 'library-*.db*' -mtime +12 -delete

# The copy is made beside the database: in /tmp it would count against the server's memory.
cleanup() {
  docker compose exec -T app rm -f /data/backup.db || true
  rm -f "$file.part"
}
trap cleanup EXIT
# VACUUM INTO writes a whole, consistent copy while the server keeps writing.
docker compose exec -T app node -e '
  const { rmSync } = require("node:fs")
  const { DatabaseSync } = require("node:sqlite")
  rmSync("/data/backup.db", { force: true })
  const db = new DatabaseSync("/data/library.db")
  db.exec("PRAGMA busy_timeout = 10000")
  db.exec("VACUUM INTO \x27/data/backup.db\x27")
  db.close()
'
docker compose exec -T app cat /data/backup.db > "$file.part"
mv "$file.part" "$file"
