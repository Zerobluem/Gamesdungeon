# GameVault Implementation Progress

Last updated: 2026-12-07
Working branch chain: `main` → `chore/reproducible-setup` → (next phases branched from the previous phase).
Nothing is pushed to `main`; every phase lives on its own branch.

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

## Phase 5 — Pricing engine ⏳ NEXT
- **Branch:** `feat/pricing-engine`

## Phase 6 — CI & quality gates ⏳ PENDING
- **Branch:** `test/ci-quality-gates`

## Phase 7 — Deployment ⏳ PENDING
- **Branch:** `chore/deployment`

---

## Cross-cutting remaining issues
See the audit in the conversation and each phase section above. Updated after every phase.
