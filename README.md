# GameVault — Cross-Platform Gaming Collection Intelligence Platform

GameVault unifies **Steam** and **Epic Games Store** libraries into one analytical workspace with duplicate detection, estimated collection valuation, backlog tracking, and wishlist deal monitoring.

## Technology Stack
- **Frontend (`frontend/`):** Angular 19 (Standalone Components, Reactive Forms, Router, HttpClient, RxJS, Angular Material, Chart.js, SCSS)
- **Backend (`backend/`):** Node.js, Express.js, TypeScript (Modular SOA Architecture)
- **Database:** MySQL 8.0 (`mysql2/promise` + SQL migrations in `backend/migrations/`). *Sandbox workaround:* If `DATABASE_HOST` is not configured or MySQL 8 is unreachable (e.g., in container previews without a MySQL daemon), `backend/src/config/database.ts` automatically activates a persistent local `sql.js` relational database in `.data/gamevault.sqlite` so all features remain testable end-to-end.

## Installation & Setup

1. **Install dependencies:**
   ```bash
   npm install
   npm --prefix frontend install --legacy-peer-deps
   ```
2. **Database (MySQL 8):**
   - Start MySQL 8 locally via Docker (`docker compose up -d`) or MySQL Workbench, and execute `backend/migrations/001_initial_schema.sql` and `002_seed_platforms.sql`.
   - Copy `.env.example` to `.env` and fill in `DATABASE_HOST`, `DATABASE_USER`, `DATABASE_PASSWORD`, `JWT_SECRET`, `STEAM_API_KEY`, and `RAWG_API_KEY`.
3. **Build & Run:**
   ```bash
   npm run build
   npm run dev
   ```
   Or run backend (`npm --prefix backend run dev` on port 4000) and Angular dev server (`npm --prefix frontend start` on port 4200 with proxy) separately.

## Testing
```bash
npm test
```
Runs unit tests (`title-normalizer`, `epic-parser`, `steam-normalizer`) and Express + SQL integration tests (`auth`, `library`, `duplicates`, `analytics`, `wishlist`, `steam-openid`).

## External API Limitations (Technical Honesty)
- **Steam:** `GetOwnedGames` requires a server-side `STEAM_API_KEY` and public Steam "Game details" privacy settings.
- **Epic Games Store:** No public third-party OAuth or `GetOwnedGames` API exists; GameVault supports CSV/JSON upload with editable preview and manual entry without inventing missing playtime.
- **CheapShark & Frankfurter:** Collection value is always labeled as an **estimate** based on cached USD storefront prices; Frankfurter ECB rates exclude unsupported currencies (such as TND), falling back cleanly to USD.
