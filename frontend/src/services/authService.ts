import type {
  AuthResponse,
  AuthUser,
  ForgotPasswordResponse,
  OAuthProvidersStatus,
} from '../types/auth';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api';

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
    ...init,
  });

  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error ?? `Request failed with status ${response.status}`);
  }
  return data;
}

export const authService = {
  getProviders: () => requestJson<{ providers: OAuthProvidersStatus }>('/auth/providers'),

  getCurrentUser: () => requestJson<{ user: AuthUser }>('/auth/me'),

  login: (payload: { email: string; password: string; rememberMe: boolean }) =>
    requestJson<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  signup: (payload: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
    acceptTerms: boolean;
  }) =>
    requestJson<AuthResponse>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () =>
    requestJson<{ message: string }>('/auth/logout', {
      method: 'POST',
    }),

  completeOnboarding: (payload: { missionFocus: string; organization?: string }) =>
    requestJson<{ user: AuthUser }>('/auth/onboarding', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  forgotPassword: (email: string) =>
    requestJson<ForgotPasswordResponse>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  resetPassword: (payload: {
    token: string;
    password: string;
    confirmPassword: string;
  }) =>
    requestJson<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
