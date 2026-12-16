#!/bin/bash
# CI startup script for backend — assumes PostgreSQL is already available
# (e.g., GitHub Actions postgres service). No Docker checks.
# Starts uvicorn in the foreground (CI manages the process lifecycle).

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
cd "$BACKEND_DIR"

if [ ! -d "venv" ]; then
    echo "Creating virtual environment..."
    python3 -m venv venv
fi

source venv/bin/activate

if ! python -c "import fastapi" 2>/dev/null; then
    echo "Installing dependencies..."
    pip install -r requirements.txt
fi

echo "Starting FastAPI server on http://localhost:8000"
exec uvicorn main:app --host 0.0.0.0 --port 8000
