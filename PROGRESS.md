# GameVault Implementation Progress

Last updated: 2026-12-07
Working branch chain: `main` → `chore/reproducible-setup` → … → `chore/deployment` → `fix/session-cookies` → `verify/mysql8` → `verify/pricing-engine` → `review/frontend`.
Nothing is pushed to `main`; every phase lives on its own branch. `review/frontend` is pushed for CI only.

## Verification commands (run after each phase)
```
npm install            # repo root
npm test               # backend unit + integration
npm run lint           # backend + frontend typecheck
npm run build          # Angular production build + backend typecheck
```

---

## Phase 0 — Reproducible setup ✅ COMPLETE
- **Branch:** `chore/reproducible-setup`
- **Commit:** `f15b55f` chore: make setup reproducible and CWD-independent
- **Changes**
  - Verified the Angular app has zero source/config references to the root React/Vite scaffold, then removed it (`src/`, root `index.html`, `vite.config.ts`, root `tsconfig.json`, AI Studio `metadata.json`, `bun.lock`).
  - Root `package.json` is now a thin orchestrator over `backend/` and `frontend/`; removed React/Tailwind/Vite/Gemini and duplicated backend deps.
  - Added `backend/src/config/paths.ts`; embedded DB, migrations and Angular dist are resolved from the repo root, not the process CWD.
  - Standardized the backend port to **4000** (matches the Angular proxy and README).
  - Root `.env` is canonical; `backend/.env` still loads for compatibility.
  - `JWT_SECRET`: fail-fast in production, clearly labelled dev-only fallback with a warning in development.
  - Fixed the vitest include pattern so tests run from the repo root **and** from `backend/`.
  - `.gitignore` now covers `.data/`, `.angular/`, `.vite/`, `*.tsbuildinfo`.
  - Replaced the non-portable `rm -rf` clean script with a Node one-liner.
- **Verification**
  - `npm install` (no flags) ✅
  - `npm test` → 4 files, 11/11 tests ✅ (also `npm --prefix backend run test` ✅)
  - `npm run lint` ✅, `npm run build` ✅
  - Runtime: backend started from `backend/` serves the built SPA (HTTP 200, Angular index) and writes `.data/gamevault.sqlite` at the repo root ✅
- **Remaining (addressed in later phases):** auth session lost on refresh, metadata IDOR, loose Steam postMessage origin, pricing coverage, frontend tests, CI, deployment.

## Phase 1 — Auth/session hardening ✅ COMPLETE
- **Branch:** `fix/auth-session-hardening`
- **Commit:** `0bcf8b6` fix(auth): persist sessions and harden token/origin handling
- **Changes**
  - JWT persisted in `localStorage`; `provideAppInitializer` restores the session through `/auth/me` before routing. Refresh no longer logs the user out.
  - `/auth/me` 401 no longer triggers a redirect during startup (the route guard handles it).
  - Auth middleware now verifies the token's account still exists in the database.
  - Registration unique-constraint races return 409 instead of 500.
  - CORS: removed implicit `*.run.app` trust; origins come from `APP_URL`, `FRONTEND_URL`, `CORS_EXTRA_ORIGINS` (plus localhost only outside production).
  - Steam OpenID bridge now posts to the configured frontend origin (never `*`); the SPA validates `event.origin` strictly.
  - Topbar logout no longer double-navigates.
- **Verification**
  - Backend typecheck ✅; 14/14 tests (3 new integration tests: duplicate accounts + malformed token, deleted-account token, CORS headers) ✅
  - Frontend typecheck ✅; Angular production build ✅
- **Known trade-off:** `localStorage` is XSS-readable. A cookie-based session would require a larger CSRF/session refactor; documented for later hardening.

## Phase 2 — Authorization & data integrity ✅ COMPLETE
- **Branch:** `fix/authorization-integrity`
- **Commit:** `7e4740a` fix(authz): enforce ownership and preserve catalog/merge integrity
- **Changes**
  - `PUT /api/games/:id` now requires the caller to own the game (403 otherwise).
  - `/api/library/import` payloads are validated with zod (bounded titles, playtime, URLs, ownership enums, max 2000 items).
  - `linkPlatformId` returns the canonical owner of a `(platform, external id)` pair; conflicts are logged instead of silently dropped, and catalog resolution follows the existing owner.
  - Wishlist entries added by title create/match a canonical game instead of attaching fake Steam ownership.
  - Duplicate merge re-points wishlist and achievement rows (with collision handling) inside the transaction.
  - New integration tests: `catalog-merge.test.ts`; extended `api.test.ts`.
- **Verification:** backend typecheck ✅; 18/18 tests across 5 files ✅ (a merge bug was found by the new test and fixed).

## Phase 3 — Performance & background work ✅ COMPLETE
- **Branch:** `perf/scalable-queries-and-jobs`
- **Commit:** `9161f79` perf(library): push filtering, sorting and pagination into SQL
- **Changes**
  - `getUnifiedLibrary` now filters, sorts and paginates in SQL (`queryUserLibraryGameIds`); copies and prices are fetched only for the requested page.
  - Available genres are derived from the user's full collection.
  - Epic preview matches against the entire catalog (bounded 500-row pages) instead of the first 500 games.
  - Steam achievement sync is wrapped as best-effort: it can no longer mark a successful library import as failed.
  - Tests: SQL filter/pagination/sort assertions and a 600-game catalog matching test.
- **Verification:** backend typecheck ✅; 20/20 tests across 6 files ✅
- **Remaining:** pricing/deal refresh and valuation network calls move to the pricing phase; achievements still sync only for the top 5 Steam games (UI work in Phase 4).

## Phase 4 — Feature completion ✅ COMPLETE
- **Branch:** `feat/feature-completion`
- **Commit:** `00058c7` feat: complete achievements, password change, search and UX gaps
- **Changes**
  - Achievements overview API (`GET /api/achievements`) and Angular achievements page, plus sidebar route.
  - Password change (`PUT /api/users/me/password`) with current-password verification and a settings form.
  - Duplicate merge now migrates achievement definitions/unlocks as well as wishlist rows.
  - Topbar shows RAWG external search results and can add them to the wishlist.
  - Library sorting supports "recently added" and an explicit direction control.
  - Wishlist target-price edits are debounced (600 ms) and all wishlist mutations report errors.
  - Error banners added to library, game detail, duplicates, platforms, analytics and profile.
  - Material icon font fixed (was loading the Round family that `mat-icon` never uses).
- **Verification:** backend typecheck ✅; 21/21 tests ✅; frontend typecheck ✅; Angular production build ✅
- **Remaining:** public-profile visibility is still not exposed as a route; per-user price alerts UI is deferred to the pricing phase.

## Phase 5 — Pricing engine ✅ COMPLETE
- **Branch:** `feat/pricing-engine`
- **Commit:** `1b90940` feat(pricing): multi-provider pricing engine with provenance and diagnostics
- **Investigation results**
  - **Why only 8 of ~1,020 games had individual prices:** `PricingService.getCollectionValuation` synchronously warmed at most **8** uncached games per request (`.slice(0, 8)`) and no background job existed. Nothing else ever priced the rest.
  - **Existing Epic scraper:** there is none in this repository. Epic integration is CSV/JSON import (`epic-parser.util.ts`, `epic.service.ts`), and it never produced valuations.
  - **~$20,000 aggregate valuation:** not present in this repository at this commit, so there was no stored aggregate or provenance to preserve or distribute. The new engine only writes individual provider prices; every total is derived by summing them. Legacy price rows keep their values (confidence 1, status available), so existing valuations are unchanged.
- **Implemented**
  - Providers in priority order: **EGDATA** (primary; live-verified, no key), **IsThereAnyDeal** (API-key gated), **CheapShark** (fallback). RAWG stays metadata-only.
  - Edition-aware normalized-title matching with confidence scoring; external-ID hits score 1.0; uncertain matches (`< PRICING_MIN_CONFIDENCE`, default 0.8) are recorded as `needs_review` and never stored as accepted prices.
  - Each price stores provider, store, region, currency, status, confidence, match method, provider ref and timestamp.
  - Statuses: `available`, `free_to_play`, `unavailable`, `pending`, `unknown`, `delisted` (the last two are modelled but no current provider signals them).
  - Persistent enrichment queue, batching, per-provider throttling, retries with exponential backoff, background worker, provider health tracking.
  - MySQL migration `003_pricing_engine.sql` with a migration ledger (ALTERs run once); embedded sql.js databases are upgraded in place.
  - Collection valuation is non-blocking and only consumes confident USD rows; all missing games are queued.
  - Diagnostics API (`GET /api/prices/diagnostics`), queue-all endpoint and an Angular **Pricing** page.
- **Verification**
  - Backend typecheck ✅; **37/37 tests** across 9 files ✅ (providers, confidence, engine, queue/backoff, merge, API)
  - Angular production build ✅
  - Live worker run priced a real game through EGDATA at 99% confidence ✅
  - Embedded-DB in-place migration verified against a pre-existing `.data` file ✅
  - **Not verified:** MySQL 8 migration path (no running Docker daemon/MySQL in this environment); ITAD live calls (no `ITAD_API_KEY` available).

## Phase 6 — CI & quality gates ✅ COMPLETE
- **Branch:** `test/ci-quality-gates`
- **Commit:** `875af68` test(ci): add GitHub Actions pipeline and quality gates
- **Changes**
  - GitHub Actions workflow on every push/PR: `npm ci` in root/backend/frontend → typechecks → backend tests → Angular production build.
  - Committed `backend/package-lock.json` for reproducible installs.
  - README documents the pricing engine; OpenAPI gains the new endpoints.
  - Deterministic recent-price ordering.
- **Verification:** `npm run lint`, `npm test` (37/37), `npm run build` from the repo root ✅; `ci.yml` parsed as valid YAML ✅.
- **Not verified:** the workflow itself has not executed on GitHub yet.
- **Deferred:** frontend unit tests (Angular 19 has no built-in test builder without adding a runner dependency).

## Phase 7 — Deployment ✅ COMPLETE
- **Branch:** `chore/deployment`
- **Commit:** `e677553` chore(deploy): add container image and full-stack compose
- **Changes**
  - Backend compiles to JS (`tsconfig.build.json`); production runs `node backend/dist/server.js`.
  - Multi-stage `Dockerfile` (Angular build → API build → production-only runtime) with a `/api/health` healthcheck.
  - `.dockerignore`, full-stack `docker-compose.yml` (MySQL 8 + app), MySQL no longer pre-runs migrations (the app owns them via the ledger).
- **Verification:** compiled server started from `backend/` (health OK, SPA served, `.data` at repo root) ✅; `docker compose config` parses ✅.
- **Not verified:** Docker image build/run (Docker daemon unavailable in this environment).

---

## Cross-cutting remaining issues
- MySQL 8 driver/migration path is implemented but could not be exercised here (no running MySQL); the embedded driver is fully tested.
- ITAD live calls are untested (no API key); EGDATA was live-verified.
- Docker image was not built (no daemon); the compiled server and compose config were verified.
- JWT is stored in `localStorage` (XSS-readable); a cookie-based session would be a larger CSRF/session refactor.
- Password changes do not invalidate already-issued JWTs.
- `profile_visibility` still has no public profile route.
- Steam achievements sync only for the top 5 most played games.
- Pricing "needs review" entries are listed but there is no accept/reject action yet.
- No frontend unit test runner exists (documented trade-off).
- The ~$20,000 aggregate Epic valuation mentioned by the user is not present in this repository; no code path distributes aggregates across games.

---

# Production Readiness Pass (independent verification)

## PR Phase 1 — Repository and Git integrity audit ✅ COMPLETE
- **State:** on `chore/deployment` (`a0fa774`), clean working tree, remote `origin` → GitHub.
- **Chain verified:** `main → chore/reproducible-setup → fix/auth-session-hardening → fix/authorization-integrity → perf/scalable-queries-and-jobs → feat/feature-completion → feat/pricing-engine → test/ci-quality-gates → chore/deployment` (every link is an ancestor; `chore/deployment..main` is empty).
- No stashes, tags or unreachable commits; `main` remains at `13859eb`.
- Re-ran `npm run lint`, `npm test` (37/37) and `npm run build` on the latest branch: all pass.
- No discrepancies found.

## PR Phase 2 — Authentication and session security ✅ COMPLETE
- **Branch:** `fix/session-cookies`
- **Commit:** `6185320` fix(auth): migrate to HttpOnly cookie sessions with revocation and CSRF
- **Changes**
  - HttpOnly `gv_session` cookie (SameSite=Lax, Secure configurable) replaces localStorage; readable `gv_csrf` cookie + `X-CSRF-Token` header implement double-submit CSRF with timing-safe comparison.
  - `user_sessions` table (migration 004): JWTs carry a session id checked on every request. Logout revokes the session; password change revokes all other sessions; account deletion cascades.
  - Bearer auth kept for API clients (`X-Session-Mode: bearer`); browsers never receive the JWT in the response body.
  - Angular restores the session through `/auth/me` at startup; the interceptor sends credentials and the CSRF header.
- **Verification:** backend typecheck ✅; **43/43 tests** (6 new: cookie flags, CSRF enforcement, logout revocation, deleted account, expired session, password-change revocation) ✅; frontend typecheck + production build ✅; live PowerShell session flow (register → me → 403 no CSRF → 201 with CSRF → logout → 401) ✅.

## PR Phase 3 — Real MySQL 8 verification ✅ COMPLETE
- **Branch:** `verify/mysql8`
- **Commit:** `7318bfb` fix(db): verify against real MySQL 8 and fix migration/connection issues
- **Environment:** isolated, clean MySQL **8.4.7** instance (temporary data directory, port 3307, empty password root) — the existing WAMP data directory was never touched.
- **Verified**
  - All four migrations apply to an empty database and are recorded in `schema_migrations`; a reconnect skips them (idempotent).
  - 17 tables, the pricing columns, unique indexes and foreign keys match expectations.
  - Cookie-session registration, library filtering over JSON genres, wishlist CRUD, pricing queue processing, diagnostics, analytics, Epic CSV preview/confirm, duplicate merge and data/session persistence across a DB restart.
  - Unreachable MySQL falls back to embedded SQL with a usable API.
- **Bugs found and fixed by the real database run**
  - The migration runner dropped any statement chunk starting with a comment line (skipping the first statement of every migration file).
  - `002` used `VALUES()` in `ON DUPLICATE KEY UPDATE` (deprecated/removed in newer MySQL 8 releases) → `INSERT IGNORE`.
  - `caching_sha2_password` over plain TCP could not connect → opt-in `DATABASE_SSL` / `DATABASE_ALLOW_PUBLIC_KEY_RETRIEVAL` settings (both off by default).
- **MySQL vs embedded:** identical API-level outcomes for all shared workflows; the three differences above were MySQL-specific and are fixed. The MySQL suite is env-gated (`MYSQL_VERIFY=1`), 6/6 passing.
- **Not verified:** Steam OpenID against the real Steam service (needs interactive credentials).

## PR Phase 4 — Pricing engine validation ✅ COMPLETE- **Branch:** `verify/pricing-engine`
- **Commit:** `ade870b` feat(pricing): validate providers live and at 1,000-game scale
- **Provider fixes from live verification:** CheapShark required a descriptive `User-Agent` (now sent by all providers); CheapShark store de-duplication happened before confidence filtering (moved after).
- **1,000-game dataset metrics** (base games, editions, remasters, DLC, bundles, F2P, delisted, no-match, ambiguous):

| Metric | Value |
|---|---|
| Total games / processed | 1000 / 1000 |
| Accepted individual prices | 722 |
| Verified available prices | 662 |
| Free-to-play | 20 |
| Unavailable | 40 |
| Historical prices only | 0 (no history provider) |
| Ambiguous matches rejected | 230 |
| Unmatched games | 48 |
| Pending jobs | 0 |
| Failed jobs | 48 |
| Needs-review jobs | 230 |
| Incorrect matches | 0 |
| Low-confidence prices stored | 0 |
| By provider | EGDATA 650, ITAD 53, CheapShark 19 |

- **Other verification:** existing prices survive a total provider outage ✅; queue jobs survive a MySQL restart ✅; currency conversion and fallback ✅.
- **Live providers:** EGDATA and CheapShark verified against the real APIs (Hades: $19.99 and $24.99, 99% confidence). ITAD parsing is unit-tested but **not live-verified** (no API key).
- **~$20,000 investigation:** Epic exports exist in Downloads (`My_Epic_Games_Library.csv`, 1,021 titles; order-history JSON, 1,021 items, all free). The nominal list value of the 743 priced free items sums to **$19,986.77**, while the amount actually paid is **$0**. It is a nominal value of free giveaways, not a market valuation, and it is not stored in the repository. The exports were read only and nothing was distributed.

## PR Phase 5 — Frontend quality and functionality ✅ COMPLETE
- **Branch:** `review/frontend`
- **Commit:** `7e32e83` fix(ui): verify the Angular app in a real browser and close gaps
- **Verified in Chromium** (912×670 responsive breakpoint against the live Express server): register, dashboard, library (manual add modal, genre filter), game detail, wishlist add, pricing diagnostics, platforms, analytics, achievements, profile, settings save, logout, route-guard redirect, re-login, refresh persistence. **Zero console errors** on every page; the Material icon font is applied and loaded.
- **Fixes:** startup `/auth/me` probe skipped when no session hint exists (removed the anonymous 401); EGDATA minor-unit conversion (Hades II `2999` → $29.99, previously stored as $2,999); frontend vitest setup for the pure pipes (4 tests) wired into root `npm test` and CI.
- **Not verified:** desktop-width layout (the browser tool has no viewport override); mobile/tablet CSS breakpoint exercised.

## PR Phase 6 — Docker and deployment verification ✅ COMPLETE
- **Branch:** `review/frontend` (compose fix `76650d3`)
- **Docker Desktop was started via `docker desktop start`; daemon 29.8.1.** `docker compose build app` built `gamesdungeon-app` (315 MB) and `docker compose up -d` ran MySQL 8.0 + the app.
- **Verified:** both containers healthy; app logs show `Connected to MySQL 8 at mysql:3306/gamevault`; all four migrations present in `gamevault.schema_migrations` and 17 tables; `/api/health` reports `driver=mysql`; the Angular SPA is served by Express; register/manual-add/login work; data and the cookie session survive `docker compose restart app` **and** a full `down`/`up` recreation; `docker stop` logs `[GameVault] SIGTERM received, shutting down.` and restart recovers; the image environment contains no secrets, no `.env` files are inside the image, and image history contains no secret values.
- **Compose fix:** `DATABASE_ALLOW_PUBLIC_KEY_RETRIEVAL=true` for the local plain-TCP MySQL (or use TLS in production).

## PR Phase 7 — CI/CD verification ✅ COMPLETE
- **Branch:** `review/frontend`
- **Commit:** `b062ea2` test(ci): run the MySQL verification suite in GitHub Actions (workflow already added in Phase 6 of the previous pass, `875af68`)
- **GitHub Actions actually executed:** branch `review/frontend` was pushed (never `main`), run [47751966813](https://github.com/Zerobluem/Gamesdungeon/actions/runs/47751966813) concluded **success** for both jobs:
  - `Typecheck, test and build` — success
  - `MySQL 8 migrations and workflows` (mysql:8.0 service) — success
- The workflow installs reproducibly (`npm ci` in all three workspaces), runs typechecks, backend + frontend tests, the Angular production build, the compiled backend build and the MySQL integration suite.

## PR Phase 8 — Final audit and merge preparation ✅ COMPLETE
- Clean installation: removed all `node_modules`, reinstalled with `npm ci` (root/backend/frontend) ✅
- `npm test`: backend **48 passed / 7 gated-skipped**, frontend **4 passed** ✅
- `npm run lint` ✅, `npm run build` ✅
- MySQL suite re-run against a fresh database on the isolated MySQL 8.4.7 instance: **6/6** ✅
- Only `.env.example` files are tracked; no database files, API keys or Epic exports are committed; no hard-coded production secrets found ✅
- 118 files changed vs `main`, working tree clean ✅

## Final remaining limitations
- ITAD live calls are not verified (no `ITAD_API_KEY` in this environment); parsing is unit-tested.
- Steam OpenID linking against the real Steam service is not verified (needs interactive credentials).
- The desktop-width frontend layout is not browser-tested (no viewport override in the browser tool).
- JWT-in-cookie sessions use `SameSite=Lax` + double-submit CSRF; a stricter same-site/HTTPS-only deployment is recommended for production.
- The `~$20k` Epic figure is a nominal value of free giveaways, explained above; no aggregate exists in the repository.



