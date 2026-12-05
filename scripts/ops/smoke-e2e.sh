#!/usr/bin/env bash
set -euo pipefail

# Automated Release-Gate API Smoke Test against any live local/staging backend.
# Exercises /health -> /ready -> signup -> create account -> create tx -> PDF/XLSX export -> JSON backup -> DELETE /auth/me cleanup.
# Usage: BASE_URL=http://127.0.0.1:8080 ./scripts/ops/smoke-e2e.sh

BASE_URL="${BASE_URL:-http://127.0.0.1:8080}"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

UNIQUE_SUFFIX="$(date +%s)$RANDOM"
EMAIL="smoke.${UNIQUE_SUFFIX}@example.com"
MOBILE="+9199${UNIQUE_SUFFIX:0:8}"
MPIN="482913"

echo "1. Checking /health and /ready at ${BASE_URL}..."
curl -fsS "${BASE_URL}/health" >/dev/null
curl -fsS "${BASE_URL}/ready" >/dev/null

echo "2. Signing up temporary smoke user..."
SIGNUP_JSON="$(curl -fsS -X POST "${BASE_URL}/api/v1/auth/signup" \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"Smoke Runner\",\"email\":\"${EMAIL}\",\"mobile\":\"${MOBILE}\",\"mpin\":\"${MPIN}\"}")"

ACCESS_TOKEN="$(node -e "const d=JSON.parse(process.argv[1]); console.log(d.data.tokens.access_token);" "$SIGNUP_JSON")"
if [[ -z "$ACCESS_TOKEN" ]]; then
  echo "FAIL: Did not receive access_token from signup" >&2
  exit 1
fi

echo "3. Creating INR savings account..."
ACC_JSON="$(curl -fsS -X POST "${BASE_URL}/api/v1/accounts" \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"name":"HDFC Smoke Savings","type":"SAVINGS","starting_balance":5000000,"mask_number":"4102","currency":"INR"}')"
ACC_ID="$(node -e "const d=JSON.parse(process.argv[1]); console.log(d.data.id);" "$ACC_JSON")"

echo "4. Fetching category & creating sample expense..."
CATS_JSON="$(curl -fsS "${BASE_URL}/api/v1/categories" -H "Authorization: Bearer ${ACCESS_TOKEN}")"
CAT_ID="$(node -e "const d=JSON.parse(process.argv[1]); console.log(d.data[0].id);" "$CATS_JSON")"

curl -fsS -X POST "${BASE_URL}/api/v1/transactions" \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"account_id\":\"${ACC_ID}\",\"category_id\":\"${CAT_ID}\",\"type\":\"EXPENSE\",\"amount\":45000,\"currency\":\"INR\",\"merchant_name\":\"Blue Tokai Coffee\",\"source\":\"MANUAL\"}" >/dev/null

echo "5. Testing statement downloads (.xlsx & .pdf)..."
curl -fsS -X POST "${BASE_URL}/api/v1/reports/export" \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"format":"xlsx","include_splits":false}' \
  --output "${TMP_DIR}/stmt.xlsx"

curl -fsS -X POST "${BASE_URL}/api/v1/reports/export" \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"format":"pdf","include_splits":false}' \
  --output "${TMP_DIR}/stmt.pdf"

head -c 4 "${TMP_DIR}/stmt.pdf" | grep -q "%PDF"
test -s "${TMP_DIR}/stmt.xlsx"

echo "6. Testing JSON compliance export..."
curl -fsS "${BASE_URL}/api/v1/profile/export" \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  --output "${TMP_DIR}/backup.json"
test -s "${TMP_DIR}/backup.json"

echo "7. Cleaning up smoke test user via DELETE /api/v1/auth/me..."
curl -fsS -X DELETE "${BASE_URL}/api/v1/auth/me" \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"mpin\":\"${MPIN}\"}" >/dev/null

echo "Smoke E2E passed completely and cleaned up temporary user."
