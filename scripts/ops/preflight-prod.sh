#!/usr/bin/env bash
set -euo pipefail

# Validates production environment variables & git secret hygiene prior to deploy.
# Usage: ./scripts/ops/preflight-prod.sh [--env-file backend/.env.production]

ENV_FILE=""
if [[ "${1:-}" == "--env-file" && -n "${2:-}" ]]; then
  ENV_FILE="$2"
  if [[ ! -f "$ENV_FILE" ]]; then
    echo "ERROR: env file not found: $ENV_FILE" >&2
    exit 1
  fi
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

failures=0

check_non_empty() {
  local name="$1"
  local val="${!name:-}"
  if [[ -z "$val" ]]; then
    echo "FAIL: $name is missing or empty" >&2
    failures=$((failures + 1))
  else
    echo "PASS: $name is configured"
  fi
}

if [[ "${APP_ENV:-}" != "production" ]]; then
  echo "FAIL: APP_ENV must be 'production' (got '${APP_ENV:-unset}')" >&2
  failures=$((failures + 1))
else
  echo "PASS: APP_ENV=production"
fi

JWT_VAL="${JWT_SECRET:-}"
if [[ ${#JWT_VAL} -lt 32 ]] || [[ "$JWT_VAL" == *"replace-with"* ]] || [[ "$JWT_VAL" == *"example"* ]]; then
  echo "FAIL: JWT_SECRET must be >= 32 characters and not a sample placeholder (generate with: openssl rand -hex 32)" >&2
  failures=$((failures + 1))
else
  echo "PASS: JWT_SECRET length & entropy guard passed"
fi

check_non_empty "DATABASE_URL"
if [[ "${DATABASE_URL:-}" == *"sslmode=disable"* ]] && [[ "${DATABASE_URL:-}" != *"localhost"* ]] && [[ "${DATABASE_URL:-}" != *"127.0.0.1"* ]]; then
  echo "WARN: DATABASE_URL uses sslmode=disable for a remote database; prefer sslmode=require" >&2
fi

OTP_VAL="${OTP_PROVIDER:-}"
if [[ "$OTP_VAL" != "resend" && "$OTP_VAL" != "smtp" ]]; then
  echo "FAIL: OTP_PROVIDER must be 'resend' or 'smtp' in production (got '${OTP_VAL:-unset}')" >&2
  failures=$((failures + 1))
else
  echo "PASS: OTP_PROVIDER=$OTP_VAL"
  if [[ "$OTP_VAL" == "resend" ]]; then
    check_non_empty "RESEND_API_KEY"
  else
    check_non_empty "SMTP_HOST"
    check_non_empty "SMTP_USER"
    check_non_empty "SMTP_PASS"
  fi
fi

CORS_VAL="${CORS_ALLOWED_ORIGINS:-}"
if [[ -z "$CORS_VAL" ]] || [[ "$CORS_VAL" == *"*"* ]]; then
  echo "FAIL: CORS_ALLOWED_ORIGINS must be explicitly set without wildcard '*'" >&2
  failures=$((failures + 1))
else
  echo "PASS: CORS_ALLOWED_ORIGINS explicitly scoped"
fi

if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  if git ls-files | grep -E '(^|/)\.env(\..+)?$' | grep -qv '\.env\.example$'; then
    echo "FAIL: One or more .env files are tracked in git!" >&2
    failures=$((failures + 1))
  else
    echo "PASS: Git contains zero tracked .env files"
  fi
fi

if [[ $failures -gt 0 ]]; then
  echo "Production preflight failed with $failures error(s)." >&2
  exit 1
fi

echo "Production preflight checks passed."
