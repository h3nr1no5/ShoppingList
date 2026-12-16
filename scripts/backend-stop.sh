#!/bin/bash
# Stop the FastAPI backend server.
#
# Usage:
#   bash scripts/backend-stop.sh          # stop backend server
#   bash scripts/backend-stop.sh --db     # also stop PostgreSQL container

set -u

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
LOG_DIR="$ROOT_DIR/.tmp"
PID_FILE="$LOG_DIR/backend.pid"

STOP_DB=0
for arg in "$@"; do
    case "$arg" in
        --db) STOP_DB=1 ;;
        -h|--help)
            echo "Usage: bash scripts/backend-stop.sh [--db]"
            echo ""
            echo "Stops the FastAPI backend server."
            echo "  --db   Also stop the PostgreSQL docker compose container"
            exit 0
            ;;
        *)
            echo "Unknown argument: $arg" >&2
            exit 1
            ;;
    esac
done

descendants() {
    local pid="$1" child
    for child in $(pgrep -P "$pid" 2>/dev/null); do
        descendants "$child"
        echo "$child"
    done
}

kill_tree() {
    local pid="$1" pids
    pids="$(descendants "$pid") $pid"
    # shellcheck disable=SC2086
    kill $pids 2>/dev/null || true
}

pid_alive() {
    [ -f "$1" ] && [ -n "$(cat "$1" 2>/dev/null)" ] && kill -0 "$(cat "$1" 2>/dev/null)" 2>/dev/null
}

STOPPED_ANYTHING=0

if pid_alive "$PID_FILE"; then
    PID="$(cat "$PID_FILE")"
    if ps -p "$PID" -o command= 2>/dev/null | grep -qE "uvicorn|main:app|python"; then
        echo "Stopping backend (PID: $PID)..."
        kill_tree "$PID"
        STOPPED_ANYTHING=1
    else
        echo "Backend PID file is stale; ignoring."
    fi
fi
rm -f "$PID_FILE"

# Fallback: kill uvicorn processes (matches old backend/stop.sh behavior)
LEFTOVER="$( { pgrep -f "uvicorn main:app"; pgrep -f "main:app"; } 2>/dev/null | sort -u )"
if [ -n "$LEFTOVER" ]; then
    echo "Stopping remaining backend process(es): $(echo $LEFTOVER | tr '\n' ' ')"
    # shellcheck disable=SC2086
    kill $LEFTOVER 2>/dev/null || true
    STOPPED_ANYTHING=1
fi

if [ "$STOP_DB" -eq 1 ]; then
    if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
        echo "Stopping PostgreSQL container..."
        (cd "$BACKEND_DIR" && docker compose down) || echo "Warning: failed to stop PostgreSQL container."
    else
        echo "Docker not available or daemon not running; skipping PostgreSQL."
    fi
fi

if [ "$STOPPED_ANYTHING" -eq 0 ]; then
    echo "No running backend server found."
fi
echo "Done."
