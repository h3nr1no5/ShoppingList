#!/bin/bash
# Stop the full Shopping List app (backend + frontend + PostgreSQL).
#
# Usage: ./stop-dev.sh

set -u

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"

RUN_DIR="${TMPDIR:-/tmp}"
RUN_DIR="${RUN_DIR%/}/shoppinglist-app"
BACKEND_PID_FILE="$RUN_DIR/backend.pid"
FRONTEND_PID_FILE="$RUN_DIR/frontend.pid"

# Print all descendant PIDs of $1 (post-order: children before parent).
descendants() {
    local pid="$1" child
    for child in $(pgrep -P "$pid" 2>/dev/null); do
        descendants "$child"
        echo "$child"
    done
}

# Kill a process and its children.
kill_tree() {
    local pid="$1" pids
    pids="$(descendants "$pid") $pid"
    # shellcheck disable=SC2086
    kill $pids 2>/dev/null || true
}

# True if PID file exists and the PID is alive.
pid_alive() {
    [ -f "$1" ] && [ -n "$(cat "$1" 2>/dev/null)" ] && kill -0 "$(cat "$1" 2>/dev/null)" 2>/dev/null
}

STOPPED_ANYTHING=0

# --- Backend ---
if pid_alive "$BACKEND_PID_FILE"; then
    PID="$(cat "$BACKEND_PID_FILE")"
    if ps -p "$PID" -o command= 2>/dev/null | grep -qE "uvicorn|main:app"; then
        echo "Stopping backend (PID: $PID)..."
        kill_tree "$PID"
        STOPPED_ANYTHING=1
    else
        echo "Backend PID file is stale; ignoring."
    fi
fi
rm -f "$BACKEND_PID_FILE"

# Fallback: any uvicorn main:app / main:app process (same as backend/stop.sh)
LEFTOVER="$( { pgrep -f "uvicorn main:app"; pgrep -f "main:app"; } 2>/dev/null | sort -u )"
if [ -n "$LEFTOVER" ]; then
    echo "Stopping remaining backend process(es): $(echo $LEFTOVER | tr '\n' ' ')"
    # shellcheck disable=SC2086
    kill $LEFTOVER 2>/dev/null || true
    STOPPED_ANYTHING=1
fi

# --- Frontend ---
if pid_alive "$FRONTEND_PID_FILE"; then
    PID="$(cat "$FRONTEND_PID_FILE")"
    if ps -p "$PID" -o command= 2>/dev/null | grep -qE "npm|vite|node"; then
        echo "Stopping frontend (PID: $PID)..."
        kill_tree "$PID"
        STOPPED_ANYTHING=1
    else
        echo "Frontend PID file is stale; ignoring."
    fi
fi
rm -f "$FRONTEND_PID_FILE"

# Fallback: Vite dev server(s) started from this repo's frontend directory.
# Match "--host" so unrelated `vite preview` processes are not touched.
VITE_PIDS="$(pgrep -f "$FRONTEND_DIR/node_modules/.bin/vite --host" 2>/dev/null; pgrep -f "$FRONTEND_DIR/node_modules/vite/bin/vite.js --host" 2>/dev/null)"
if [ -n "$VITE_PIDS" ]; then
    echo "Stopping remaining frontend dev server(s): $(echo $VITE_PIDS | tr '\n' ' ')"
    # shellcheck disable=SC2086
    kill $VITE_PIDS 2>/dev/null || true
    STOPPED_ANYTHING=1
fi

# --- PostgreSQL ---
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    echo "Stopping PostgreSQL container..."
    (cd "$BACKEND_DIR" && docker compose down) || echo "Warning: failed to stop PostgreSQL container."
else
    echo "Docker not available or daemon not running; skipping PostgreSQL."
fi

if [ "$STOPPED_ANYTHING" -eq 0 ]; then
    echo "No running backend or frontend found."
fi
echo "Done."
