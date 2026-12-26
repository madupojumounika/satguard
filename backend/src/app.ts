import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import type { IUserStore } from './models/User.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createMissionRouter } from './routes/missionRoutes.js';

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
  app.use(express.json({ limit: '64kb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'satguard-ai-backend' });
  });

  app.use('/api/auth', createAuthRouter(userStore));
  app.use('/api/mission', createMissionRouter(userStore));

  return app;
}
