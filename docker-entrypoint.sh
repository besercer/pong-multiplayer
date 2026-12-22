#!/bin/sh

echo "[Pong] Starting WebSocket server on port ${WS_PORT:-3001}..."
node dist/server.js &
WS_PID=$!

echo "[Pong] Starting Next.js server on port ${PORT:-3000}..."
node server.js &
NEXT_PID=$!

# Graceful shutdown on SIGTERM/SIGINT (docker stop / ctrl-c)
cleanup() {
  echo "[Pong] Shutting down gracefully..."
  kill $WS_PID $NEXT_PID 2>/dev/null
  wait $WS_PID $NEXT_PID 2>/dev/null
  exit 0
}
trap cleanup SIGTERM SIGINT

# Monitor loop: exit the container if either process dies.
# POSIX `wait $PID1 $PID2` blocks until BOTH exit — meaning a crashed
# WS server keeps the container "running" from Docker's perspective and
# Docker never restarts it. Polling avoids that trap.
while kill -0 $WS_PID 2>/dev/null && kill -0 $NEXT_PID 2>/dev/null; do
  sleep 1
done

# One of the processes exited unexpectedly — let Docker restart the container
echo "[Pong] A server process exited unexpectedly. Triggering container restart..."
kill $WS_PID $NEXT_PID 2>/dev/null
wait $WS_PID $NEXT_PID 2>/dev/null
exit 1
