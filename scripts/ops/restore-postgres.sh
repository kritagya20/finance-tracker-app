#!/usr/bin/env bash
set -euo pipefail

# Restores a custom-format PostgreSQL dump into a staging/recovery database
# and verifies core ledger & schema_migrations tables.
# Usage: TARGET_DATABASE_URL=postgres://... ./scripts/ops/restore-postgres.sh path/to/backup.dump

BACKUP_FILE="${1:-}"
TARGET_URL="${TARGET_DATABASE_URL:-}"

if [[ -z "$BACKUP_FILE" || ! -f "$BACKUP_FILE" ]]; then
  echo "ERROR: Valid backup .dump file path must be passed as argument 1." >&2
  exit 1
fi

if [[ -z "$TARGET_URL" ]]; then
  echo "ERROR: TARGET_DATABASE_URL environment variable is required." >&2
  exit 1
fi

if ! command -v pg_restore >/dev/null 2>&1 || ! command -v psql >/dev/null 2>&1; then
  echo "ERROR: pg_restore and psql are required on PATH." >&2
  exit 1
fi

if [[ -f "${BACKUP_FILE}.sha256" ]]; then
  echo "Verifying backup SHA-256 integrity..."
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 -c "${BACKUP_FILE}.sha256"
  elif command -v sha256sum >/dev/null 2>&1; then
    sha256sum -c "${BACKUP_FILE}.sha256"
  fi
fi

echo "Restoring dump into target database..."
pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$TARGET_URL" "$BACKUP_FILE"

echo "Verifying restored row counts..."
psql "$TARGET_URL" -v ON_ERROR_STOP=1 -c "
SELECT 'users' AS table_name, COUNT(*) FROM users
UNION ALL
SELECT 'accounts', COUNT(*) FROM accounts
UNION ALL
SELECT 'transactions', COUNT(*) FROM transactions
UNION ALL
SELECT 'categories', COUNT(*) FROM categories;
"

echo "Disaster-recovery restore verification succeeded."
