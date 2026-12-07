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

## Phase 1 — Auth/session hardening ⏳ PENDING
- **Branch:** `fix/auth-session-hardening`

## Phase 2 — Authorization & data integrity ⏳ PENDING
- **Branch:** `fix/authorization-integrity`

## Phase 3 — Performance & background work ⏳ PENDING
- **Branch:** `perf/scalable-queries-and-jobs`

## Phase 4 — Feature completion ⏳ PENDING
- **Branch:** `feat/feature-completion`

## Phase 5 — Pricing engine ⏳ PENDING
- **Branch:** `feat/pricing-engine`

## Phase 6 — CI & quality gates ⏳ PENDING
- **Branch:** `test/ci-quality-gates`

## Phase 7 — Deployment ⏳ PENDING
- **Branch:** `chore/deployment`

---

## Cross-cutting remaining issues
See the audit in the conversation and each phase section above. Updated after every phase.
