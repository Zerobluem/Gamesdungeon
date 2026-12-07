# GameVault — Cross-Platform Gaming Collection Intelligence Platform

GameVault unifies **Steam** and **Epic Games Store** libraries into one analytical workspace with duplicate detection, estimated collection valuation, backlog tracking, and wishlist deal monitoring.

## Technology Stack
- **Frontend (`frontend/`):** Angular 19 (Standalone Components, Reactive Forms, Router, HttpClient, RxJS, Angular Material, Chart.js, SCSS)
- **Backend (`backend/`):** Node.js, Express.js, TypeScript (modular SOA architecture)
- **Database:** MySQL 8.0 (`mysql2/promise` + SQL migrations in `backend/migrations/`). *Sandbox fallback:* when `DATABASE_HOST` is not configured or MySQL is unreachable, `backend/src/config/database.ts` automatically uses a persistent embedded `sql.js` database at `.data/gamevault.sqlite` so every feature remains testable end to end.

## Repository Layout
```
backend/    Express + TypeScript API, migrations, tests
frontend/   Angular 19 SPA
docs/       Architecture and OpenAPI documentation
```

All runtime paths (`.data/`, `frontend/dist/`, `backend/migrations/`) are resolved from the repository root, so the backend behaves identically whether it is started from the repo root or from `backend/`.

## Installation & Setup

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```
   (equivalently: `npm install && npm --prefix backend install && npm --prefix frontend install`)

2. **Configure the environment:**
   - Copy `.env.example` to `.env` in the repository root and fill in `DATABASE_HOST`, `DATABASE_USER`, `DATABASE_PASSWORD`, `JWT_SECRET`, `STEAM_API_KEY`, and `RAWG_API_KEY` as needed.
   - `JWT_SECRET` is mandatory in production. In development a clearly labelled insecure fallback is used when it is missing.
   - The root `.env` is canonical; `backend/.env` is still read for backwards compatibility, but root values win.

3. **Database (MySQL 8):**
   - Start MySQL locally: `docker compose up -d`
   - Migrations in `backend/migrations/` run automatically when the backend connects to MySQL. They can also be executed manually.
   - Leave `DATABASE_HOST` empty to use the embedded SQL fallback.

## Running

```bash
# API on http://localhost:4000
npm run dev

# Angular dev server on http://localhost:4200 (proxies /api to :4000)
npm --prefix frontend start
```

Production-style run (Express serves the built Angular SPA):

```bash
npm run build
npm start        # http://localhost:4000
```

Docker (frontend + API + MySQL 8):

```bash
cp .env.example .env      # then fill in JWT_SECRET, DATABASE_PASSWORD, DATABASE_ROOT_PASSWORD
docker compose up -d --build
```

- **GameVault UI:** http://localhost:8080 (nginx serves the Angular build and proxies `/api` to the backend)
- **API:** http://localhost:4000/api (direct) or http://localhost:8080/api (through the frontend origin)
- **MySQL:** reachable only on the internal Docker network; data lives in the `gamevault_mysql_data` volume.

The backend runs the compiled Express server, applies MySQL migrations itself (with a migration
ledger) on startup, and is configured with `DATABASE_REQUIRED=true` so it never silently falls back
to embedded storage in this deployment. Stop with `docker compose down` (add `-v` only if you intend
to delete the database), inspect with `docker compose logs -f`, and rebuild with
`docker compose up -d --build`. Change the generated secrets in `.env` before exposing the app.

## Testing

```bash
npm test         # backend unit + integration tests (runs from backend/)
npm run lint     # backend + frontend TypeScript checks
npm run build    # Angular production build + backend typecheck
```

## External API Limitations (Technical Honesty)
- **Steam:** `GetOwnedGames` requires a server-side `STEAM_API_KEY` and public Steam "Game details" privacy settings.
- **Epic Games Store:** no public third-party OAuth or `GetOwnedGames` API exists; GameVault supports CSV/JSON upload with editable preview and manual entry without inventing missing playtime.
- **CheapShark & Frankfurter:** collection value is always labelled as an **estimate** based on cached USD storefront prices; Frankfurter ECB rates exclude unsupported currencies (such as TND), falling back cleanly to USD.

## Pricing Engine
Individual game prices are enriched in the background by a provider chain:

1. **EGDATA** (`https://api.egdata.app`, no key) — Epic Games Store offers and regional prices.
2. **IsThereAnyDeal** (`ITAD_API_KEY` required) — cross-store prices.
3. **CheapShark** — fallback.

Matching uses normalized titles, edition awareness, external IDs and confidence scoring. Matches below `PRICING_MIN_CONFIDENCE` (default `0.8`) are never accepted automatically; they are listed for review in the **Pricing** page (`/api/prices/diagnostics`). Every stored price keeps its provider, store, region, currency, status, confidence, match method and timestamp. RAWG is used for metadata only.

Relevant environment variables: `EGDATA_API_BASE_URL`, `ITAD_API_KEY`, `PRICING_REGION`, `PRICING_MIN_CONFIDENCE`.

## Security
- Browser sessions use an **HttpOnly, SameSite=Lax cookie** backed by a server-side session row; logout, password changes and account deletion revoke sessions.
- Cookie-authenticated mutations require a **CSRF** header (double-submit token). Bearer tokens remain available for API clients.
- Set `COOKIE_SECURE=true` (the default when `NODE_ENV=production`) and serve over HTTPS in production.
- `JWT_SECRET` is required in production; the backend refuses to start without it.

## Continuous Integration
`.github/workflows/ci.yml` runs typechecks, backend tests and the production build on every push and pull request.

