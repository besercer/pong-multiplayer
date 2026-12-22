#!/usr/bin/env bash
# ─── Validate required environment variables for production ───
# Usage: ./scripts/validate-env.sh [env-file]
# Default env-file: .env (in project root)
# Exit 0 = all required vars set, Exit 1 = missing vars

set -euo pipefail

ENV_FILE="${1:-.env}"

# Required variables (no defaults in docker-compose.prod.yml)
REQUIRED_VARS=(
  "POSTGRES_PASSWORD"
  "NEXTAUTH_URL"
  "NEXTAUTH_SECRET"
  "NEXT_PUBLIC_WS_URL"
  "ALLOWED_ORIGINS"
)

if [ ! -f "$ENV_FILE" ]; then
  echo "ERROR: Env file '$ENV_FILE' not found"
  exit 1
fi

# Source the env file to get variable values
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

missing=0

for var in "${REQUIRED_VARS[@]}"; do
  val="${!var:-}"
  if [ -z "$val" ]; then
    echo "MISSING: $var (required, no default)"
    missing=$((missing + 1))
  fi
done

if [ "$missing" -gt 0 ]; then
  echo ""
  echo "ERROR: $missing required variable(s) missing in $ENV_FILE"
  exit 1
fi

echo "All required environment variables are set ($ENV_FILE)"
exit 0
