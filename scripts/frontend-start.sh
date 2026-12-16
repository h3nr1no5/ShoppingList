#!/bin/bash
# Start the React/Vite frontend dev server.
#
# Usage:
#   bash scripts/frontend-start.sh              # start in background, logs to .tmp/
#   bash scripts/frontend-start.sh --foreground # run in foreground (stdout/stderr)

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
FRONTEND_DIR="$ROOT_DIR/frontend"
LOG_DIR="$ROOT_DIR/.tmp"
PID_FILE="$LOG_DIR/frontend.pid"
LOG_FILE="$LOG_DIR/frontend.log"

FOREGROUND=0
for arg in "$@"; do
    case "$arg" in
        --foreground|-f) FOREGROUND=1 ;;
        -h|--help)
            echo "Usage: bash scripts/frontend-start.sh [--foreground]"
            echo ""
            echo "Starts the Vite dev server on :5173."
            echo "  --foreground, -f   Run in the foreground (default: background)"
            echo ""
            echo "Logs: $LOG_FILE"
            echo "Stop with: bash scripts/frontend-stop.sh"
            exit 0
            ;;
        *)
            echo "Unknown argument: $arg" >&2
            echo "Usage: bash scripts/frontend-start.sh [--foreground]" >&2
            exit 1
            ;;
    esac
done

mkdir -p "$LOG_DIR"
cd "$FRONTEND_DIR"

pid_alive() {
    [ -f "$1" ] && [ -n "$(cat "$1" 2>/dev/null)" ] && kill -0 "$(cat "$1" 2>/dev/null)" 2>/dev/null
}

# Refuse to start a duplicate when running in background.
if [ "$FOREGROUND" -eq 0 ] && pid_alive "$PID_FILE"; then
    if ps -p "$(cat "$PID_FILE")" -o command= 2>/dev/null | grep -qE "npm|vite|node"; then
        echo "Frontend already running (PID: $(cat "$PID_FILE"))."
        echo "Logs: $LOG_FILE"
        exit 0
    fi
    rm -f "$PID_FILE"
fi

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo "Installing dependencies..."
    npm install
fi

# Check if .env exists
if [ ! -f ".env" ]; then
    echo "Creating .env from template..."
    printf '# API URL (optional - uses proxy when not set)\nVITE_API_URL=\n' > .env
fi

# Check if .env.local exists (overrides for local dev)
if [ ! -f ".env.local" ]; then
    echo "Creating .env.local for local development..."
    printf '# Local development - override production VITE_API_URL\n# Empty value makes API client use /api (handled by Vite proxy)\nVITE_API_URL=\n' > .env.local
    echo "Created .env.local - frontend will use Vite proxy to localhost:8000"
fi

if [ "$FOREGROUND" -eq 1 ]; then
    echo "Starting React dev server on http://localhost:5173 (foreground)..."
    exec npm run dev -- --host
fi

echo "Starting React dev server on http://localhost:5173 (background)..."
echo "Logs: $LOG_FILE"
nohup npm run dev -- --host >> "$LOG_FILE" 2>&1 &
FRONTEND_PID=$!
echo "$FRONTEND_PID" > "$PID_FILE"

sleep 2
if ! pid_alive "$PID_FILE"; then
    echo "ERROR: Frontend exited immediately. Last log lines:" >&2
    tail -n 20 "$LOG_FILE" 2>/dev/null || true
    rm -f "$PID_FILE"
    exit 1
fi

echo "Frontend started (PID: $FRONTEND_PID)."
