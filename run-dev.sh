#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"

BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
  local pids=("$BACKEND_PID" "$FRONTEND_PID")

  for pid in "${pids[@]}"; do
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
    fi
  done

  for pid in "${pids[@]}"; do
    if [[ -n "$pid" ]]; then
      wait "$pid" 2>/dev/null || true
    fi
  done
}

trap 'cleanup; exit 130' INT TERM

if ! command -v npm >/dev/null 2>&1; then
  echo "npm is required but was not found in PATH."
  exit 1
fi

if [[ ! -d "$FRONTEND_DIR/node_modules" ]]; then
  echo "Frontend dependencies are missing. Run: cd frontend && npm install"
  exit 1
fi

if [[ -x "$BACKEND_DIR/.venv/bin/python" ]]; then
  BACKEND_PYTHON="$BACKEND_DIR/.venv/bin/python"
elif command -v python3 >/dev/null 2>&1; then
  BACKEND_PYTHON="$(command -v python3)"
else
  echo "python3 is required but was not found in PATH."
  exit 1
fi

echo "Starting backend on http://localhost:8000"
(
  cd "$BACKEND_DIR"
  exec "$BACKEND_PYTHON" -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
) &
BACKEND_PID=$!

echo "Starting frontend on http://localhost:5173"
(
  cd "$FRONTEND_DIR"
  exec npm run dev -- --host 0.0.0.0
) &
FRONTEND_PID=$!

echo "Backend PID: $BACKEND_PID"
echo "Frontend PID: $FRONTEND_PID"
echo "Press Ctrl+C to stop both."

while true; do
  if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
    if wait "$BACKEND_PID"; then
      BACKEND_STATUS=0
    else
      BACKEND_STATUS=$?
    fi
    echo "Backend exited. Stopping frontend."
    cleanup
    exit "$BACKEND_STATUS"
  fi

  if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
    if wait "$FRONTEND_PID"; then
      FRONTEND_STATUS=0
    else
      FRONTEND_STATUS=$?
    fi
    echo "Frontend exited. Stopping backend."
    cleanup
    exit "$FRONTEND_STATUS"
  fi

  sleep 1
done
