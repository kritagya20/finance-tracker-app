#!/usr/bin/env bash
set -euo pipefail

# Creates a compressed PostgreSQL custom-format dump with SHA-256 checksum.
# Usage: DATABASE_URL=postgres://... ./scripts/ops/backup-postgres.sh [output_dir]

OUT_DIR="${1:-./backups}"
DB_URL="${DATABASE_URL:-}"

if [[ -z "$DB_URL" ]]; then
  echo "ERROR: DATABASE_URL environment variable is required." >&2
  exit 1
fi

if ! command -v pg_dump >/dev/null 2>&1; then
  echo "ERROR: pg_dump is not installed on PATH." >&2
  exit 1
fi

mkdir -p "$OUT_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_FILE="${OUT_DIR}/finance_tracker_${STAMP}.dump"

echo "Creating PostgreSQL backup -> ${BACKUP_FILE}"
pg_dump --format=custom --no-owner --no-privileges --dbname="$DB_URL" --file="$BACKUP_FILE"

if command -v shasum >/dev/null 2>&1; then
  shasum -a 256 "$BACKUP_FILE" > "${BACKUP_FILE}.sha256"
elif command -v sha256sum >/dev/null 2>&1; then
  sha256sum "$BACKUP_FILE" > "${BACKUP_FILE}.sha256"
fi

echo "Backup completed cleanly: ${BACKUP_FILE}"
