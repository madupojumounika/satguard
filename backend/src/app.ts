import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import type { IUserStore } from './models/User.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createMissionRouter } from './routes/missionRoutes.js';
import { createOrbitalRouter } from './routes/orbitalRoutes.js';
import { createTelemetryRouter } from './routes/telemetryRoutes.js';
import { createAnomalyRouter } from './routes/anomalyRoutes.js';
import { createFaultRouter } from './routes/faultRoutes.js';
import { createTwinRouter } from './routes/twinRoutes.js';

export function createApp(userStore: IUserStore) {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.frontendOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '512kb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'satguard-ai-backend' });
  });

  app.use('/api/auth', createAuthRouter(userStore));
  app.use('/api/mission', createMissionRouter(userStore));
  app.use('/api/orbital', createOrbitalRouter(userStore));
  app.use('/api/digital-twin', createTwinRouter(userStore));
  app.use('/api/telemetry', createTelemetryRouter(userStore));
  app.use('/api/anomaly-detection', createAnomalyRouter(userStore));
  app.use('/api/fault-diagnosis', createFaultRouter(userStore));

  return app;
}
