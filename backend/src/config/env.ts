import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';

function resolveJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret && secret.length >= 32) {
    return secret;
  }
  if (isProd) {
    throw new Error('JWT_SECRET environment variable (min 32 chars) is required in production.');
  }
  return crypto.randomBytes(48).toString('hex');
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProd,
  port: Number(process.env.PORT ?? 5000),
  aiServiceUrl: process.env.AI_SERVICE_URL?.trim() || 'http://127.0.0.1:8001',
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI?.trim() ?? '',
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '24h',
  cookieName: process.env.COOKIE_NAME ?? 'satguard_session',
  smtpHost: process.env.SMTP_HOST?.trim() ?? '',
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpUser: process.env.SMTP_USER?.trim() ?? '',
  smtpPass: process.env.SMTP_PASS?.trim() ?? '',
  smtpFrom: process.env.SMTP_FROM ?? 'no-reply@satguard.local',
  oauthProviders: {
    google: Boolean(
      process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
    ),
  },
  oauthClientIds: {
    google: process.env.GOOGLE_CLIENT_ID?.trim() ?? '',
  },
  oauthClientSecrets: {
    google: process.env.GOOGLE_CLIENT_SECRET?.trim() ?? '',
  },
};
