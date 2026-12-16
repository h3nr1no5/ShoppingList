#!/bin/bash
# Stop the full Shopping List app (backend + frontend + PostgreSQL).
#
# Usage: bash scripts/stop-dev.sh

set -u

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

bash "$ROOT_DIR/scripts/backend-stop.sh"
bash "$ROOT_DIR/scripts/frontend-stop.sh"

# Stop PostgreSQL container
BACKEND_DIR="$ROOT_DIR/backend"
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    echo "Stopping PostgreSQL container..."
    (cd "$BACKEND_DIR" && docker compose down) || echo "Warning: failed to stop PostgreSQL container."
else
    echo "Docker not available or daemon not running; skipping PostgreSQL."
fi

echo "Done."
