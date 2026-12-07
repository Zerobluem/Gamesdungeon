import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Resolve every runtime path from this module's location instead of the
// process working directory, so the backend behaves the same whether it is
// started from the repository root or from backend/.
const moduleDir = path.dirname(fileURLToPath(import.meta.url)); // <repo>/backend/src/config

export const REPO_ROOT = path.resolve(moduleDir, '../../..');
export const BACKEND_ROOT = path.join(REPO_ROOT, 'backend');
export const MIGRATIONS_DIR = path.join(BACKEND_ROOT, 'migrations');
export const DATA_DIR = path.join(REPO_ROOT, '.data');
export const EMBEDDED_DB_PATH = path.join(DATA_DIR, 'gamevault.sqlite');
export const FRONTEND_DIST_DIR = path.join(REPO_ROOT, 'frontend', 'dist', 'gamevault', 'browser');
