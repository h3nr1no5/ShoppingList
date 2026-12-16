# AGENTS.md — Shopping List App

## What this is
Shopping list app with sharing. FastAPI backend + React/Vite frontend + PostgreSQL. Monorepo: `backend/`, `frontend/`, `infra/` (legacy Azure Bicep — deployment is on Render now).

**Architecture:** Single container serving both the FastAPI backend and the React/Vite SPA from the same origin. FastAPI mounts the built frontend as static files at `/` with SPA fallback for client-side routing.

## Quick Start
```bash
# Full local stack (PostgreSQL + backend + frontend)
bash scripts/start-dev.sh        # starts PostgreSQL, backend :8000, frontend :5173
bash scripts/stop-dev.sh         # stops backend, frontend, PostgreSQL

# Or run each piece separately (background by default, logs to .tmp/)
bash scripts/backend-start.sh     # venv + PostgreSQL + uvicorn on :8000
bash scripts/backend-stop.sh      # stops backend (add --db to also stop PostgreSQL)
bash scripts/frontend-start.sh    # installs deps + Vite dev server on :5173
bash scripts/frontend-stop.sh     # stops frontend dev server
```

Logs are written to `.tmp/backend.log` and `.tmp/frontend.log`.

> **Password reset (hidden):** Password reset UI is hidden — not in working state yet. Planned for future implementation. Backend endpoints remain; tests are skipped via `@pytest.mark.skip`.

## Migration (quantity float + unit)
```bash
bash scripts/migrate-float-unit.sh   # ALTER TABLE for existing DB
```
The script is idempotent — safe to run multiple times. Changes `quantity` to `FLOAT` and adds `unit VARCHAR(20)`.

## E2E Database Cleanup
```bash
bash scripts/e2e-db-clean.sh   # drop and recreate shoppinglist_e2e database
```
E2E tests use a dedicated `shoppinglist_e2e` PostgreSQL database, keeping the dev `shoppinglist` database clean. The database is dropped and recreated before each E2E run:
- **`bash scripts/run-e2e-tests.sh`** — handles cleanup automatically after starting PostgreSQL.
- **`cd frontend && npx playwright test`** — Playwright's webServer config chains `e2e_db_clean.sh` before starting the backend, so cleanup still happens.
- **Standalone use** — the script can be run manually to reset the E2E database at any time.

## Dev Commands
```bash
# Backend tests (requires PostgreSQL running via docker compose)
cd backend && pytest                     # all tests (excludes smoke_test.py)
cd backend && pytest tests/test_unit/    # unit only
cd backend && pytest -m integration      # integration only
cd backend && pytest -m security         # security only
cd backend && pytest -v -k "test_name"   # single test

# Smoke tests (post-deployment, requires running server)
cd backend && python smoke_test.py       # run against local :8000
# Or run via: bash scripts/run-e2e-tests.sh       # starts PostgreSQL + runs smoke tests

# E2E tests (requires PostgreSQL)
bash scripts/run-e2e-tests.sh    # starts PostgreSQL, cleans shoppinglist_e2e DB, runs Playwright
cd frontend && npx playwright test       # run Playwright tests directly (auto-cleans DB via webServer config)

# Frontend
cd frontend && npm run build   # tsc -b && vite build
cd frontend && npm run lint    # eslint
```

## Critical Gotchas

- **`SECRET_KEY` required at import time** — `auth.py` reads it on module load, raises `RuntimeError` if missing. Must be in `.env` before starting server or running tests. Generate: `python -c 'import secrets; print(secrets.token_hex(32))'`
- **Registration requires invite code** — protected by `REGISTRATION_KEY` env var (set on the Render services; never bake into the image).
- **Tests require PostgreSQL** — conftest.py uses PostgreSQL (not SQLite). Start with `cd backend && docker compose up -d`. Each test gets fresh tables via `setup_database` fixture (create_all → drop_all).
- **`pytest.ini` ignores smoke_test.py** — `addopts = --ignore=smoke_test.py` prevents accidental runs during test suite execution.
- **No migration system** — `Base.metadata.create_all` on startup. Add new models to `models.py` directly.
- **`bcrypt<4.1` pinned** — newer versions break passlib compatibility.
- **Offline queue uses localStorage** — `useOfflineQueue` hook stores pending changes under `pending_changes_{listId}`. No size limit enforcement yet. Changes persist across page refreshes but not across browser storage clears.
- **Duplicate item names rejected** — adding or editing items with duplicate names within the same list is validated and rejected.
- **Static files mounting checks for directory** — `main.py` checks if the static directory exists before mounting (allows running backend without built frontend in development).
- **Quantity is now FLOAT** — `ListItem.quantity` is `Float` (was `Integer`). Frontend uses `parseFloat`. Range: 0.1–9999. Backward compatible — integer values still accepted.
- **Items have a unit field** — `ListItem.unit` (VARCHAR(20), default `"pcs"`). Display: `{quantity} {unit}` when unit is set (e.g. `2 kg`, `1 pcs`). Falls back to `x{quantity}` when unit is empty.
- **Password reset UI is hidden** — Not in working state yet. Planned for future implementation. Backend endpoints and tests remain in place (skipped via `@pytest.mark.skip`).
- **Frontend toolchain needs Node 24** — vitest 5 fork workers crash on Node 20 (`undici decompress.js: Cannot read properties of undefined (reading 'bind')`). CI pins `node-version: "24"` in `test.yml` / `test-reusable.yml`; keep it ≥ 24 when bumping test deps.
- **Tests/Lint CI runs only on pull requests** — `test.yml` and `lint.yml` trigger on PRs to `main`/`dev` only. Direct pushes to `dev` only trigger the staging deploy, so open a PR to get full CI validation.
- **GitHub auto-disables scheduled workflows after 60 days of repo inactivity** — `monitor-render.yml` silently stopped for this reason. Re-check Actions → workflows if monitoring seems quiet after a quiet period.
- **Render free plan: one concurrent build** — never run staging and production deploys at the same time; the second `POST /deploys` gets rejected. The 2026-12-16 prod deploy failure was exactly this.
- **A dead `DATABASE_URL` crashes the service at startup** — `init_db()` runs on boot; if the DB endpoint is gone the container exits (`ENOTFOUND tenant/user ... not found`). Render env vars must point at a live database.

## Architecture

- Single-container deployment: FastAPI serves both the API (`/api/*`) and the frontend (static files at `/` with SPA fallback)
- API routes: `/api/*` (auth, lists, items) and `/health` (health check with DB connectivity)
- `/health` returns 200 with `{"status": "healthy", "database": "ok"}` when healthy, 503 with `{"status": "degraded", "database": "unreachable"}` when DB is down
- JWT auth via `python-jose`, passwords via `passlib` + `bcrypt`
- Async SQLAlchemy 2.0 with `asyncpg` (PostgreSQL)
- Share codes are UUIDs passed as `?share_code=...` query param
- Access model: owner, share code, public list, or anonymous list (no owner)
- CORS configurable via `ALLOWED_ORIGINS` (comma-separated, defaults to `http://localhost:5173`)
- `database.py` detects Azure URLs by checking for `azure` or `cloudapp` in connection string → enables SSL
- Frontend calls `/api/*` directly (same-origin); no separate API URL needed in production

### Password Reset (Planned)

Password reset UI is hidden — not in working state yet. Backend endpoints, auth code, and tests remain in place (skipped via `@pytest.mark.skip`) for future re-enabling. To restore: uncomment route definitions in `frontend/src/App.tsx`, the "Forgot Password?" link in `frontend/src/pages/Login.tsx`, and remove the `@pytest.mark.skip` decorators from the three test classes. |

## Azure Deployment (removed)

**Historical only** — the app previously deployed to Azure Container Apps; all Azure workflows (`azure-monitor.yml`, `azure-production.yml`, `azure-staging.yml`) were removed in Dec 2026 after the Render migration. The old production URL (`...azurecontainerapps.io`) and ACI staging no longer exist. Stale smoke-test-failure issues #142/#158 from this era were closed. `infra/main.bicep` and the `validate-bicep` CI job remain but are unused.

## Test Fixtures (conftest.py)

| Fixture | Description |
|---------|-------------|
| `client` | Unauthenticated async HTTP client |
| `authenticated_client` | Authenticated as test_user (`test@example.com` / `TestPassword123!`) |
| `authenticated_client_2` | Authenticated as test_user_2 (`test2@example.com` / `TestPassword456!`) |
| `test_user`, `test_user_2` | User model instances |
| `test_user_token`, `test_user_2_token` | Valid JWT tokens |
| `test_list`, `test_list_public`, `test_list_no_owner`, `test_list_with_share_code` | List variants |
| `test_item` | Item in test_list |
| `db_session` | Clean isolated DB session per test |
| `setup_database` (autouse) | Creates all tables before test, drops after |

## Key Files
- `Dockerfile` — root multi-stage build (Node build → Python runtime)
- `backend/main.py` — FastAPI app entry point, routes, and static file mounting
- `backend/models.py` — SQLAlchemy models (User, ShoppingList, ListItem)
- `backend/auth.py` — JWT + password hashing, plus `create_password_reset_token()` and `verify_password_reset_token()` for password reset JWT handling
- `backend/crud.py` — database operations
- `backend/database.py` — async engine + session setup
- `backend/smoke_test.py` — post-deployment smoke tests
- `scripts/backend-start.sh` / `scripts/backend-stop.sh` — backend start/stop (logs to `.tmp/`)
- `scripts/frontend-start.sh` / `scripts/frontend-stop.sh` — frontend start/stop (logs to `.tmp/`)
- `scripts/backend-ci-run.sh` — CI backend startup script
- `frontend/src/api/client.ts` — API client
- `frontend/src/App.tsx` — router + auth context
- `frontend/src/hooks/useOfflineQueue.ts` — offline mutation queue hook
- `frontend/e2e/` — Playwright E2E tests
- `frontend/playwright.deploy.config.ts` — deployment-specific E2E config (no webServer, runs against deployed instance)
- `scripts/start-dev.sh` — starts the full local stack (PostgreSQL + backend + frontend) in the background
- `scripts/stop-dev.sh` — stops the full local stack (backend, frontend, PostgreSQL)
- `scripts/run-e2e-tests.sh` — convenience script for local E2E tests
- `.github/workflows/deploy-render-staging.yml` — Render staging deploy (push to `dev` or manual dispatch)
- `.github/workflows/deploy-render-production.yml` — Render production deploy (push to `main` or manual dispatch, with rollback)
- `.github/workflows/monitor-render.yml` — hourly `/health` check against production
- `infra/main.bicep` — legacy Azure infrastructure (unused; kept only for the `validate-bicep` CI job)
- `scripts/migrate-float-unit.sh` — DB migration for float quantity + unit column
- `scripts/e2e-db-clean.sh` — drops and recreates the `shoppinglist_e2e` database

## Render Deployment

Deployments happen on Render for both staging (`dev`) and production (`main`).

### CI/CD Setup

**Staging** (`.github/workflows/deploy-render-staging.yml`) — triggers on push to `dev` (with path filters) or via `workflow_dispatch`:
1. Builds Docker image → scans with Trivy (CRITICAL/HIGH) → pushes to `ghcr.io` tagged `:dev` and `:dev-<sha>`
2. Triggers Render deploy (empty body — service pulled from its configured `:dev` tag)
3. Polls until deploy is live (up to 15 minutes)
4. Runs smoke tests (Python)

**Production** (`.github/workflows/deploy-render-production.yml`) — triggers on push to `main` (with path filters) or via `workflow_dispatch`:
1. Captures current live deploy ID for rollback
2. Builds Docker image → scans with Trivy (CRITICAL/HIGH) → pushes to `ghcr.io` tagged `:main` and `:main-<sha>`
3. Triggers Render deploy
4. Polls until deploy is live (up to 15 minutes)
5. Runs smoke tests (Python)
6. Rolls back to previous deploy on failure (`continue-on-error` — a rollback attempt when no new deploy started just logs)

All Render API calls use `curl --fail-with-body` so failures print Render's actual error response.

### Prerequisites (Render Dashboard)

1. **Create API key** — Account Settings → API Keys → Create
2. **Create Web Service** — New Web Service → tab "Existing Image"
   - Image URL: `ghcr.io/h3nr1no5/shoppinglist:dev` (staging) or `:main` (production)
   - Registry credential: GitHub username + `GHCR_PAT` as password
   - Port: `8000`
   - Add env vars: `SECRET_KEY`, `DATABASE_URL`, `REGISTRATION_KEY`, `RESEND_API_KEY`
3. **Deploy once** to create the service
4. **Copy service ID** from dashboard URL (`/services/srv-xxxxx`)
5. **Copy app URL** — `https://your-app.onrender.com`

### GitHub Secrets

| Secret / Variable | Source |
|-------------------|--------|
| `RENDER_API_KEY` | Render Account Settings → API Keys |
| `RENDER_SERVICE_ID` | Staging service ID (`srv-xxxxx`) |
| `RENDER_SERVICE_ID_PROD` | Production service ID (`srv-xxxxx`) |
| `RENDER_APP_URL` (variable) | Staging app URL — currently `https://shoppinglist-dpw3.onrender.com` (recreated Dec 2026) |
| `RENDER_APP_URL_PROD` (variable) | Production app URL — check Actions variables for the current value |

### Notes

- Services are **image-backed** (not Git-backed) — deploys are triggered via the API from CI/CD.
- Render autodeploy is disabled — deploys are triggered exclusively via the CI/CD pipeline.
- The `:dev` and `:main` tags are **mutable** and overwritten on each push. Immutable `:dev-<sha>` and `:main-<sha>` tags are also pushed for traceability and manual rollback.
- **Rollback:** In Render Dashboard → Service → change Image URL tag to a previous `<sha>` value.
- **Manual deploy:** Trigger via `workflow_dispatch` in GitHub Actions, or push to the relevant branch with file changes.
- **Credentials:** The service's Registry Credential must use a `GHCR_PAT` with `read:packages` scope to pull from ghcr.io. The GitHub Actions secret `GHCR_PAT` needs `write:packages` + `read:packages` (classic PAT) — `GITHUB_TOKEN` cannot push to this private package. A PAT with only read scopes fails at the "Push Docker image" step with `permission_denied: The token provided does not match expected scopes`.