import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { FRONTEND_DIST_DIR } from './config/paths.js';
import { errorMiddleware } from './middleware/error.middleware.js';
import { apiRateLimiter } from './middleware/rate-limit.middleware.js';
import apiRoutes from './routes/index.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginOpenerPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  const allowedOrigins = new Set<string>(
    [
      env.APP_URL,
      env.FRONTEND_URL,
      ...env.CORS_EXTRA_ORIGINS,
      ...(env.NODE_ENV !== 'production'
        ? ['http://localhost:3000', 'http://localhost:4000', 'http://localhost:4200']
        : []),
    ].filter(Boolean)
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        callback(null, allowedOrigins.has(origin));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use('/api', apiRateLimiter, apiRoutes);

  app.use('/api', (_req, res) => {
    res.status(404).json({
      success: false,
      message: 'API endpoint not found.',
      error: { code: 'ENDPOINT_NOT_FOUND' },
    });
  });

  // Serve built Angular SPA if present
  const angularDistPath = FRONTEND_DIST_DIR;
  if (fs.existsSync(angularDistPath)) {
    app.use(express.static(angularDistPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(angularDistPath, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({
        success: true,
        message: 'GameVault API server is running. Build frontend/ to serve the Angular UI.',
        data: { docs: '/api/health' },
      });
    });
  }

  app.use(errorMiddleware);
  return app;
}
