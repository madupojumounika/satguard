import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import type { IUserStore, PublicUser } from '../models/User.js';
import { toPublicUser } from '../models/User.js';
import { verifySessionToken } from '../utils/tokens.js';

export interface AuthenticatedRequest extends Request {
  user?: PublicUser;
}

export function createRequireAuth(userStore: IUserStore) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const cookieToken = req.cookies?.[env.cookieName] as string | undefined;
      const authHeader = req.headers.authorization;
      const bearerToken =
        authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;

      const token = cookieToken || bearerToken;
      if (!token) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const payload = verifySessionToken(token);
      const user = await userStore.findById(payload.sub);
      if (!user) {
        res.status(401).json({ error: 'Session is no longer valid.' });
        return;
      }

      req.user = toPublicUser(user);
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired authentication session.' });
    }
  };
}
