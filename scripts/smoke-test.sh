#!/usr/bin/env bash
# ─── Post-deployment smoke test ──────────────────────────────
# Usage: ./scripts/smoke-test.sh [base-url] [ws-url]
# Defaults: http://localhost:3004, ws://localhost:3005
# Exit 0 = all checks pass, Exit 1 = at least one failure

set -euo pipefail

BASE_URL="${1:-http://localhost:3004}"
WS_URL="${2:-ws://localhost:3005}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
failures=0

echo "=== Smoke Test ==="
echo "HTTP: $BASE_URL"
echo "WS:   $WS_URL"
echo ""

# ── Check 1: Health endpoint ─────────────────────────────────
echo -n "1. Health endpoint... "
HTTP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}/api/health" 2>/dev/null || echo "000")
if [ "$HTTP_STATUS" = "200" ]; then
  echo "OK (200)"
else
  echo "FAIL (status: $HTTP_STATUS)"
  failures=$((failures + 1))
fi

# ── Check 2: WebSocket handshake ─────────────────────────────
echo -n "2. WebSocket handshake... "
WS_HTTP_URL="${WS_URL/ws:/http:}"
WS_HTTP_URL="${WS_HTTP_URL/wss:/https:}"
WS_STATUS=$(curl -s -o /dev/null -w "%{http_code}" \
  -H "Connection: Upgrade" \
  -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Version: 13" \
  -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" \
  "${WS_HTTP_URL}" 2>/dev/null || echo "000")
if [ "$WS_STATUS" = "101" ]; then
  echo "OK (101 Upgrade)"
else
  echo "FAIL (status: $WS_STATUS)"
  failures=$((failures + 1))
fi

# ── Check 3: Container health ────────────────────────────────
echo -n "3. Container health... "
if command -v docker &> /dev/null; then
  UNHEALTHY=$(docker compose -f "$COMPOSE_FILE" ps --format json 2>/dev/null | grep -c '"unhealthy"' || true)
  RUNNING=$(docker compose -f "$COMPOSE_FILE" ps --format json 2>/dev/null | grep -c '"running"' || true)
  if [ "$UNHEALTHY" -gt 0 ]; then
    echo "FAIL ($UNHEALTHY unhealthy container(s))"
    failures=$((failures + 1))
  elif [ "$RUNNING" -eq 0 ]; then
    echo "SKIP (no running containers found)"
  else
    echo "OK ($RUNNING container(s) running)"
  fi
else
  echo "SKIP (docker not available)"
fi

echo ""
if [ "$failures" -gt 0 ]; then
  echo "FAILED: $failures check(s) failed"
  exit 1
fi

echo "All smoke tests passed"
exit 0
