#!/bin/bash
# Stop the React/Vite frontend dev server.
#
# Usage: bash frontend/stop.sh
#
# Only stops the Vite dev server belonging to this repo's frontend/ directory,
# so unrelated node/vite processes are left alone.
# Idempotent: exits 0 when nothing is running.

set -u

FRONTEND_DIR="$(cd "$(dirname "$0")" && pwd)"

# PID file written by the root start-dev.sh (so `bash stop-dev.sh` and this script agree).
SHARED_RUN_DIR="${TMPDIR:-/tmp}"
SHARED_RUN_DIR="${SHARED_RUN_DIR%/}/shoppinglist-app"
SHARED_PID_FILE="$SHARED_RUN_DIR/frontend.pid"

STOPPED_ANYTHING=0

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

# Wait for a PID to exit, escalating to SIGKILL after ~5s.
wait_or_kill() {
    local pid="$1" i=0
    while kill -0 "$pid" 2>/dev/null && [ "$i" -lt 10 ]; do
        sleep 0.5
        i=$((i + 1))
    done
    if kill -0 "$pid" 2>/dev/null; then
        kill -9 "$pid" 2>/dev/null || true
    fi
}

# Stop the dev server recorded in a PID file, if it is really ours.
stop_pid_file() {
    local file="$1" pid
    if pid_alive "$file"; then
        pid="$(cat "$file")"
        if ps -p "$pid" -o command= 2>/dev/null | grep -qE "npm|vite|node"; then
            echo "Stopping frontend dev server (PID: $pid)..."
            kill_tree "$pid"
            wait_or_kill "$pid"
            STOPPED_ANYTHING=1
        else
            echo "PID file $file is stale; ignoring."
        fi
    fi
    rm -f "$file"
}

stop_pid_file "$SHARED_PID_FILE"

# Fallback: Vite dev server(s) started from this repo's frontend directory
# (e.g. via frontend/run.sh, which writes no PID file).
# Match "--host" so unrelated `vite preview` processes are not touched.
VITE_PIDS="$( { pgrep -f "$FRONTEND_DIR/node_modules/.bin/vite --host"
                pgrep -f "$FRONTEND_DIR/node_modules/vite/bin/vite.js --host"; } 2>/dev/null | sort -u )"

for PID in $VITE_PIDS; do
    echo "Stopping frontend dev server (PID: $PID)..."
    kill_tree "$PID"
    wait_or_kill "$PID"
    STOPPED_ANYTHING=1
done

if [ "$STOPPED_ANYTHING" -eq 0 ]; then
    echo "No running frontend dev server found."
fi
echo "Done."
