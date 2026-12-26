import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface SessionTokenPayload {
  sub: string;
  email: string;
  role: string;
}

export function signSessionToken(payload: SessionTokenPayload, rememberMe = false): string {
  const options: SignOptions = {
    expiresIn: rememberMe ? '30d' : (env.jwtExpiresIn as SignOptions['expiresIn']),
    issuer: 'satguard-ai',
  };
  return jwt.sign(payload, env.jwtSecret, options);
}

export function verifySessionToken(token: string): SessionTokenPayload {
  const decoded = jwt.verify(token, env.jwtSecret, { issuer: 'satguard-ai' });
  if (typeof decoded === 'string' || !decoded.sub || typeof decoded.email !== 'string') {
    throw new Error('Invalid session token');
  }
  return {
    sub: String(decoded.sub),
    email: decoded.email,
    role: typeof decoded.role === 'string' ? decoded.role : 'operator',
  };
}

export function generateResetToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashResetToken(rawToken);
  return { rawToken, tokenHash };
}

export function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}
