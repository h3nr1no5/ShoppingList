#!/bin/bash
# Start the full Shopping List app for local development:
# PostgreSQL (docker compose) + FastAPI backend (:8000) + Vite frontend (:5173).
#
# Usage: ./start-dev.sh
# Stop with: ./stop-dev.sh

set -u

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"

RUN_DIR="${TMPDIR:-/tmp}"
RUN_DIR="${RUN_DIR%/}/shoppinglist-app"
BACKEND_PID_FILE="$RUN_DIR/backend.pid"
FRONTEND_PID_FILE="$RUN_DIR/frontend.pid"
BACKEND_LOG="$RUN_DIR/backend.log"
FRONTEND_LOG="$RUN_DIR/frontend.log"

mkdir -p "$RUN_DIR"

pid_alive() {
    [ -f "$1" ] && [ -n "$(cat "$1" 2>/dev/null)" ] && kill -0 "$(cat "$1" 2>/dev/null)" 2>/dev/null
}

# --- PostgreSQL ---
if ! command -v docker >/dev/null 2>&1; then
    echo "ERROR: docker is required but not found."
    exit 1
fi

if ! docker info >/dev/null 2>&1; then
    echo "ERROR: Docker daemon is not running. Start Docker Desktop or the docker service."
    exit 1
fi

cd "$BACKEND_DIR" || exit 1

if [ "$(docker compose ps -q db 2>/dev/null)" = "" ]; then
    echo "Starting PostgreSQL container..."
    docker compose up -d || { echo "ERROR: failed to start PostgreSQL container."; exit 1; }
fi

echo "Waiting for PostgreSQL to be ready..."
RETRIES=30
until docker compose exec -T db pg_isready -U postgres > /dev/null 2>&1 || [ "$RETRIES" -eq 0 ]; do
    echo "Waiting for PostgreSQL... ($RETRIES attempts remaining)"
    RETRIES=$((RETRIES - 1))
    sleep 2
done

if ! docker compose exec -T db pg_isready -U postgres > /dev/null 2>&1; then
    echo "ERROR: PostgreSQL did not start in time."
    exit 1
fi
echo "PostgreSQL is ready."

# --- Backend ---
if pid_alive "$BACKEND_PID_FILE"; then
    echo "Backend already running (PID: $(cat "$BACKEND_PID_FILE")). Skipping."
else
    if [ ! -d "$BACKEND_DIR/venv" ]; then
        echo "Creating backend virtual environment..."
        (cd "$BACKEND_DIR" && python3 -m venv venv) || { echo "ERROR: failed to create virtual environment."; exit 1; }
    fi

    if ! "$BACKEND_DIR/venv/bin/python" -c "import fastapi" 2>/dev/null; then
        echo "Installing backend dependencies..."
        (cd "$BACKEND_DIR" && venv/bin/pip install -r requirements.txt) || { echo "ERROR: failed to install backend dependencies."; exit 1; }
    fi

    if [ ! -f "$BACKEND_DIR/.env" ]; then
        echo "Creating backend/.env from template..."
        cp "$BACKEND_DIR/.env.example" "$BACKEND_DIR/.env"
        echo "Please edit backend/.env and add your SECRET_KEY"
    fi

    echo "Starting backend (log: $BACKEND_LOG)..."
    nohup bash -c "cd '$BACKEND_DIR' && exec venv/bin/python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000" >> "$BACKEND_LOG" 2>&1 &
    BACKEND_PID=$!
    echo "$BACKEND_PID" > "$BACKEND_PID_FILE"

    sleep 2
    if ! pid_alive "$BACKEND_PID_FILE"; then
        echo "ERROR: Backend exited immediately. Last log lines:"
        tail -n 20 "$BACKEND_LOG" 2>/dev/null
        rm -f "$BACKEND_PID_FILE"
        exit 1
    fi
fi

# --- Frontend ---
if pid_alive "$FRONTEND_PID_FILE"; then
    echo "Frontend already running (PID: $(cat "$FRONTEND_PID_FILE")). Skipping."
else
    if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
        echo "Installing frontend dependencies..."
        (cd "$FRONTEND_DIR" && npm install) || { echo "ERROR: failed to install frontend dependencies."; exit 1; }
    fi

    if [ ! -f "$FRONTEND_DIR/.env" ]; then
        echo "Creating frontend/.env from template..."
        printf '# API URL (optional - uses proxy when not set)\nVITE_API_URL=\n' > "$FRONTEND_DIR/.env"
    fi

    if [ ! -f "$FRONTEND_DIR/.env.local" ]; then
        echo "Creating frontend/.env.local for local development..."
        printf '# Local development - override production VITE_API_URL\n# Empty value makes API client use /api (handled by Vite proxy)\nVITE_API_URL=\n' > "$FRONTEND_DIR/.env.local"
    fi

    echo "Starting frontend (log: $FRONTEND_LOG)..."
    nohup bash -c "cd '$FRONTEND_DIR' && exec npm run dev -- --host" >> "$FRONTEND_LOG" 2>&1 &
    FRONTEND_PID=$!
    echo "$FRONTEND_PID" > "$FRONTEND_PID_FILE"

    sleep 2
    if ! pid_alive "$FRONTEND_PID_FILE"; then
        echo "ERROR: Frontend exited immediately. Last log lines:"
        tail -n 20 "$FRONTEND_LOG" 2>/dev/null
        rm -f "$FRONTEND_PID_FILE"
        exit 1
    fi
fi

echo ""
echo "Shopping List app is running."
echo "  Backend:  http://localhost:8000"
echo "  Frontend: http://localhost:5173"
echo "  Logs:     $BACKEND_LOG"
echo "            $FRONTEND_LOG"
echo "Stop with: bash \"$ROOT_DIR/stop-dev.sh\""
