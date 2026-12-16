#!/bin/bash
# Start the FastAPI backend server.
#
# Usage:
#   bash scripts/backend-start.sh              # start in background, logs to .tmp/
#   bash scripts/backend-start.sh --foreground # run in foreground (stdout/stderr)
#
# The script ensures PostgreSQL is running, venv/deps/.env exist, then starts uvicorn.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
LOG_DIR="$ROOT_DIR/.tmp"
PID_FILE="$LOG_DIR/backend.pid"
LOG_FILE="$LOG_DIR/backend.log"

FOREGROUND=0
for arg in "$@"; do
    case "$arg" in
        --foreground|-f) FOREGROUND=1 ;;
        -h|--help)
            echo "Usage: bash scripts/backend-start.sh [--foreground]"
            echo ""
            echo "Starts PostgreSQL (docker compose) and the FastAPI backend on :8000."
            echo "  --foreground, -f   Run uvicorn in the foreground (default: background)"
            echo ""
            echo "Logs: $LOG_FILE"
            echo "Stop with: bash scripts/backend-stop.sh"
            exit 0
            ;;
        *)
            echo "Unknown argument: $arg" >&2
            echo "Usage: bash scripts/backend-start.sh [--foreground]" >&2
            exit 1
            ;;
    esac
done

mkdir -p "$LOG_DIR"
cd "$BACKEND_DIR"

pid_alive() {
    [ -f "$1" ] && [ -n "$(cat "$1" 2>/dev/null)" ] && kill -0 "$(cat "$1" 2>/dev/null)" 2>/dev/null
}

# Refuse to start a duplicate when running in background.
if [ "$FOREGROUND" -eq 0 ] && pid_alive "$PID_FILE"; then
    if ps -p "$(cat "$PID_FILE")" -o command= 2>/dev/null | grep -qE "uvicorn|main:app"; then
        echo "Backend already running (PID: $(cat "$PID_FILE"))."
        echo "Logs: $LOG_FILE"
        exit 0
    fi
    rm -f "$PID_FILE"
fi

# Check if venv exists
if [ ! -d "venv" ]; then
    echo "Creating virtual environment..."
    python3 -m venv venv
fi

# Install dependencies if needed
if ! venv/bin/python -c "import fastapi" 2>/dev/null; then
    echo "Installing dependencies..."
    venv/bin/pip install -r requirements.txt
fi

# Check if .env exists
if [ ! -f ".env" ]; then
    echo "Creating .env from template..."
    cp .env.example .env
    echo "Please edit backend/.env and add your SECRET_KEY"
fi

# Start PostgreSQL container if not running
if [ "$(docker compose ps -q db 2>/dev/null)" = "" ]; then
    echo "Starting PostgreSQL container..."
    docker compose up -d
fi

# Wait for PostgreSQL to be ready
echo "Waiting for PostgreSQL to be ready..."
RETRIES=30
until docker compose exec -T db pg_isready -U postgres > /dev/null 2>&1 || [ "$RETRIES" -eq 0 ]; do
    echo "Waiting for PostgreSQL... ($RETRIES attempts remaining)"
    RETRIES=$((RETRIES - 1))
    sleep 2
done

if [ "$RETRIES" -eq 0 ]; then
    echo "ERROR: PostgreSQL did not start in time." >&2
    exit 1
fi

echo "PostgreSQL is ready."

if [ "$FOREGROUND" -eq 1 ]; then
    echo "Starting FastAPI server on http://localhost:8000 (foreground)..."
    exec venv/bin/python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
fi

echo "Starting FastAPI server on http://localhost:8000 (background)..."
echo "Logs: $LOG_FILE"
nohup venv/bin/python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000 >> "$LOG_FILE" 2>&1 &
BACKEND_PID=$!
echo "$BACKEND_PID" > "$PID_FILE"

sleep 2
if ! pid_alive "$PID_FILE"; then
    echo "ERROR: Backend exited immediately. Last log lines:" >&2
    tail -n 20 "$LOG_FILE" 2>/dev/null || true
    rm -f "$PID_FILE"
    exit 1
fi

echo "Backend started (PID: $BACKEND_PID)."
