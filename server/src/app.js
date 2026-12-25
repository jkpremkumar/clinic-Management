import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import clinicRoutes from './routes/clinics.routes.js';
import patientRoutes from './routes/patients.routes.js';
import aiRoutes from './routes/ai.routes.js';
import visitRoutes from './routes/visits.routes.js';
import reportRoutes from './routes/reports.routes.js';
import demoRoutes from './routes/demo.routes.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // Online, requests pass through the host's proxies (Vercel -> Render). Trust them so rate limits see each
  // visitor's own address instead of counting everyone as the proxy. Off locally and in tests.
  if (env.isProduction) app.set('trust proxy', true);
  app.use(helmet());
  app.use(cors({ origin: env.clientOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false }));

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/clinics', clinicRoutes);
  app.use('/api/patients/:id/visits', visitRoutes);
  app.use('/api/patients', patientRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/demo', demoRoutes);

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status ?? 500;
    if (status >= 500) logger.error('unhandled error', { message: err.message, stack: err.stack });
    res.status(status).json({ error: status >= 500 && env.isProduction ? 'Internal server error' : err.message, ...(err.code ? { code: err.code } : {}) });
  });
  return app;
}
