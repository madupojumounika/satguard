import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { env } from '../config/env.js';
import { authRateLimiter, passwordResetRateLimiter } from '../middleware/rateLimiter.js';
import { createRequireAuth, type AuthenticatedRequest } from '../middleware/requireAuth.js';
import { toPublicUser, type IUserStore } from '../models/User.js';
import { hashPassword, isStrongPassword, verifyPassword } from '../utils/password.js';
import { generateResetToken, hashResetToken, signSessionToken } from '../utils/tokens.js';

const signupSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
    email: z.string().trim().email('Please enter a valid email address.').toLowerCase(),
    password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: 'You must accept the Terms of Use and Privacy Policy.' }),
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })
  .refine((data) => isStrongPassword(data.password), {
    message:
      'Password must include uppercase, lowercase, a number, and a special character.',
    path: ['password'],
  });

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').toLowerCase(),
  password: z.string().min(1, 'Password is required.').max(128),
  rememberMe: z.boolean().optional().default(false),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').toLowerCase(),
});

const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid reset token.'),
    password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })
  .refine((data) => isStrongPassword(data.password), {
    message:
      'Password must include uppercase, lowercase, a number, and a special character.',
    path: ['password'],
  });

const onboardingSchema = z.object({
  missionFocus: z.string().trim().min(2).max(120),
  organization: z.string().trim().max(120).optional().default(''),
});

function setSessionCookie(res: Response, token: string, rememberMe: boolean) {
  res.cookie(env.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    path: '/',
    maxAge: rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000,
  });
}

async function sendResetEmail(email: string, resetUrl: string): Promise<boolean> {
  if (!env.smtpHost || !env.smtpUser || !env.smtpPass) {
    return false;
  }

  const transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass,
    },
  });

  await transporter.sendMail({
    from: env.smtpFrom,
    to: email,
    subject: 'SatGuard AI — Password Reset Request',
    text: `Reset your SatGuard AI password using this link (valid for 15 minutes): ${resetUrl}`,
  });
  return true;
}

export function createAuthRouter(userStore: IUserStore): Router {
  const router = Router();
  const requireAuth = createRequireAuth(userStore);

  router.get('/providers', (_req, res) => {
    res.json({
      providers: env.oauthProviders,
    });
  });

  router.get('/oauth/:provider', (req, res) => {
    const provider = req.params.provider.toLowerCase();
    const callbackUrl = `${env.frontendOrigin}/api/auth/oauth/${provider}/callback`;

    if (
      provider === 'google' &&
      env.oauthClientIds.google &&
      env.oauthClientSecrets.google
    ) {
      const state = crypto.randomBytes(24).toString('hex');
      res.cookie('satguard_oauth_state', state, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.isProd,
        path: '/',
        maxAge: 10 * 60 * 1000,
      });

      const params = new URLSearchParams({
        client_id: env.oauthClientIds.google,
        redirect_uri: callbackUrl,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        prompt: 'select_account',
      });
      res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
      return;
    }

    res.status(501).json({
      error:
        'Google OAuth is not configured on the backend yet. Add both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env.',
    });
  });

  router.get('/oauth/google/callback', async (req, res) => {
    const redirectError = (message: string) => {
      const target = `${env.frontendOrigin}/auth?oauthError=${encodeURIComponent(message)}`;
      res.redirect(target);
    };

    const googleError = typeof req.query.error === 'string' ? req.query.error : '';
    if (googleError) {
      redirectError('Google sign-in was cancelled or denied.');
      return;
    }

    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const cookieState =
      typeof req.cookies?.satguard_oauth_state === 'string'
        ? req.cookies.satguard_oauth_state
        : '';

    res.clearCookie('satguard_oauth_state', {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.isProd,
      path: '/',
    });

    if (!code) {
      redirectError('Missing authorization code from Google.');
      return;
    }

    if (cookieState && state !== cookieState) {
      redirectError('OAuth state verification failed. Please try signing in again.');
      return;
    }

    if (!env.oauthClientIds.google || !env.oauthClientSecrets.google) {
      redirectError('Google OAuth credentials are not configured on the server.');
      return;
    }

    const callbackUrl = `${env.frontendOrigin}/api/auth/oauth/google/callback`;

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: env.oauthClientIds.google,
          client_secret: env.oauthClientSecrets.google,
          redirect_uri: callbackUrl,
          grant_type: 'authorization_code',
        }),
      });

      const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string;
        error_description?: string;
      };

      if (!tokenRes.ok || !tokenJson.access_token) {
        redirectError(
          tokenJson.error_description || 'Unable to exchange Google authorization code.'
        );
        return;
      }

      const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });

      const profile = (await profileRes.json().catch(() => ({}))) as {
        email?: string;
        email_verified?: boolean;
        name?: string;
      };

      const normalizedEmail = profile.email?.trim().toLowerCase() ?? '';
      if (!profileRes.ok || !normalizedEmail || profile.email_verified === false) {
        redirectError('Google account does not have a verified email address.');
        return;
      }

      let user = await userStore.findByEmail(normalizedEmail);
      if (!user) {
        const displayName =
          profile.name?.trim().slice(0, 120) || normalizedEmail.split('@')[0] || 'Operator';
        const randomPasswordHash = await hashPassword(crypto.randomBytes(32).toString('hex'));
        user = await userStore.create({
          fullName: displayName,
          email: normalizedEmail,
          passwordHash: randomPasswordHash,
        });
      }

      const token = signSessionToken(
        { sub: user.id, email: user.email, role: user.role },
        true
      );
      setSessionCookie(res, token, true);

      const destination = user.onboardingCompleted ? '/mission-control' : '/onboarding';
      res.redirect(`${env.frontendOrigin}${destination}`);
    } catch {
      redirectError('Google authentication failed while contacting OAuth servers.');
    }
  });

  router.post('/signup', authRateLimiter, async (req, res) => {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid registration data.',
      });
      return;
    }

    const { fullName, email, password } = parsed.data;
    const existing = await userStore.findByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = await hashPassword(password);
    const created = await userStore.create({ fullName, email, passwordHash });
    const token = signSessionToken(
      { sub: created.id, email: created.email, role: created.role },
      false
    );
    setSessionCookie(res, token, false);

    res.status(201).json({
      user: toPublicUser(created),
      token,
    });
  });

  router.post('/login', authRateLimiter, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid login credentials.',
      });
      return;
    }

    const { email, password, rememberMe } = parsed.data;
    const user = await userStore.findByEmail(email);
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signSessionToken(
      { sub: user.id, email: user.email, role: user.role },
      rememberMe
    );
    setSessionCookie(res, token, rememberMe);

    res.json({
      user: toPublicUser(user),
      token,
    });
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(env.cookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.isProd,
      path: '/',
    });
    res.json({ message: 'Signed out successfully.' });
  });

  router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  router.post('/onboarding', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = onboardingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid onboarding details.',
      });
      return;
    }

    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const updated = await userStore.updateById(req.user.id, {
      onboardingCompleted: true,
      missionFocus: parsed.data.missionFocus,
      organization: parsed.data.organization,
    });

    if (!updated) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    res.json({ user: toPublicUser(updated) });
  });

  router.post('/forgot-password', passwordResetRateLimiter, async (req, res) => {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Please enter a valid email address.',
      });
      return;
    }

    const user = await userStore.findByEmail(parsed.data.email);
    let devResetToken: string | undefined;

    if (user) {
      const { rawToken, tokenHash } = generateResetToken();
      const expiresAt = Date.now() + 15 * 60 * 1000;
      await userStore.updateById(user.id, {
        resetTokenHash: tokenHash,
        resetTokenExpiresAt: expiresAt,
      });

      const resetUrl = `${env.frontendOrigin}/auth?resetToken=${rawToken}`;
      const sent = await sendResetEmail(user.email, resetUrl).catch(() => false);
      if (!sent && !env.isProd) {
        devResetToken = rawToken;
      }
    }

    res.json({
      message:
        'If an account exists for that email address, password reset instructions have been generated.',
      ...(devResetToken ? { devResetToken } : {}),
    });
  });

  router.post('/reset-password', passwordResetRateLimiter, async (req, res) => {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid password reset request.',
      });
      return;
    }

    const tokenHash = hashResetToken(parsed.data.token);
    const user = await userStore.findByResetTokenHash(tokenHash);
    if (!user || !user.resetTokenExpiresAt || user.resetTokenExpiresAt < Date.now()) {
      res.status(400).json({ error: 'Reset token is invalid or has expired.' });
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);
    await userStore.updateById(user.id, {
      passwordHash,
      resetTokenHash: null,
      resetTokenExpiresAt: null,
    });

    res.json({ message: 'Password updated successfully. You may now sign in.' });
  });

  return router;
}
