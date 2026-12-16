#!/bin/bash
# Run backend tests with PostgreSQL

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
cd "$BACKEND_DIR"

# Check if venv exists
if [ ! -d "venv" ]; then
    echo "Creating virtual environment..."
    python3 -m venv venv
fi

# Install dependencies if needed
if ! venv/bin/python -c "import pytest" 2>/dev/null; then
    echo "Installing dependencies..."
    venv/bin/pip install -r requirements.txt
fi

# Check if PostgreSQL is running
if [ "$(docker compose ps -q db 2>/dev/null)" = "" ]; then
    echo "Starting PostgreSQL container..."
    docker compose up -d

    # Wait for PostgreSQL to be ready
    echo "Waiting for PostgreSQL..."
    RETRIES=30
    until docker compose exec -T db pg_isready -U postgres > /dev/null 2>&1 || [ "$RETRIES" -eq 0 ]; do
        echo "Waiting for PostgreSQL... ($RETRIES attempts remaining)"
        RETRIES=$((RETRIES - 1))
        sleep 2
    done

    if [ "$RETRIES" -eq 0 ]; then
        echo "ERROR: PostgreSQL did not start in time."
        exit 1
    fi
    echo "PostgreSQL is ready."
fi

# Run tests
echo "Running tests..."
venv/bin/python -m pytest -v "$@"
