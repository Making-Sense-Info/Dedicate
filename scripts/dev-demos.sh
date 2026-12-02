#!/usr/bin/env bash
# Run both local demos:
#   Dedicator API  http://127.0.0.1:8080
#   Dedicator UI   http://localhost:5173
#   Dedissemination http://localhost:5174
#
# Ctrl+C stops all three.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEDICATOR_SCRIPTS="$ROOT/dedicator/scripts"
DEDISS_SCRIPTS="$ROOT/dedissemination/scripts"

API_PID=""
WEB_PID=""
DISS_PID=""

cleanup() {
  for pid in "$DISS_PID" "$WEB_PID" "$API_PID"; do
    if [[ -n "${pid}" ]] && kill -0 "${pid}" 2>/dev/null; then
      kill "${pid}" 2>/dev/null || true
      wait "${pid}" 2>/dev/null || true
    fi
  done
}
trap cleanup EXIT INT TERM

echo "Starting Dedicator API (:8080)…"
"${DEDICATOR_SCRIPTS}/dev-api.sh" &
API_PID=$!

ready=0
for _ in $(seq 1 90); do
  if curl -sf "http://127.0.0.1:8080/api/health" >/dev/null 2>&1; then
    ready=1
    break
  fi
  if ! kill -0 "${API_PID}" 2>/dev/null; then
    echo "Dedicator API exited before becoming ready." >&2
    exit 1
  fi
  sleep 0.4
done

if [[ "${ready}" -ne 1 ]]; then
  echo "Dedicator API did not become ready at http://127.0.0.1:8080/api/health" >&2
  exit 1
fi

echo "API ready — starting Dedicator UI (:5173)…"
"${DEDICATOR_SCRIPTS}/dev-web.sh" &
WEB_PID=$!

echo "Starting Dedissemination (:5174)…"
"${DEDISS_SCRIPTS}/dev.sh" &
DISS_PID=$!

echo
echo " demos running"
echo "  Dedicator        http://localhost:5173"
echo "  Dedissemination  http://localhost:5174"
echo "  Dedicator API    http://127.0.0.1:8080/api/health"
echo
echo "Ctrl+C stops all."

# Wait until any child exits (or Ctrl+C)
while true; do
  for pid in "$API_PID" "$WEB_PID" "$DISS_PID"; do
    if ! kill -0 "${pid}" 2>/dev/null; then
      echo "A process exited (pid ${pid}) — shutting down." >&2
      exit 1
    fi
  done
  sleep 1
done
