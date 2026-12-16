#!/bin/bash
# Start the full Shopping List app for local development:
# PostgreSQL (docker compose) + FastAPI backend (:8000) + Vite frontend (:5173).
#
# Usage: bash scripts/start-dev.sh
# Stop with: bash scripts/stop-dev.sh

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

bash "$ROOT_DIR/scripts/backend-start.sh"
bash "$ROOT_DIR/scripts/frontend-start.sh"

echo ""
echo "Shopping List app is running."
echo "  Backend:  http://localhost:8000"
echo "  Frontend: http://localhost:5173"
echo "  Logs:     $ROOT_DIR/.tmp/backend.log"
echo "            $ROOT_DIR/.tmp/frontend.log"
echo "Stop with: bash scripts/stop-dev.sh"
