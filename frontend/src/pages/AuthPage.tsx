import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Brain,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Radar,
  Rocket,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { AuthStaticBackdrop } from '../components/AuthStaticBackdrop';
import { SatGuardLogo } from '../components/SatGuardLogo';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import type { OAuthProvidersStatus } from '../types/auth';

export type AuthViewMode = 'signin' | 'signup' | 'forgot' | 'reset';

interface AuthPageProps {
  initialMode?: 'signin' | 'signup';
}

const FEATURE_HIGHLIGHTS = [
  { label: 'Real Satellite Data', icon: Globe, colorClass: 'text-[#13AAFF]' },
  { label: '3D Visualization', icon: Box, colorClass: 'text-[#38BDF8]' },
  { label: 'AI-Powered Insights', icon: Brain, colorClass: 'text-[#13AAFF]' },
  { label: 'Mission Security', icon: ShieldCheck, colorClass: 'text-emerald-400' },
];

function evaluatePasswordStrength(pw: string) {
  const checks = {
    length: pw.length >= 8,
    lower: /[a-z]/.test(pw),
    upper: /[A-Z]/.test(pw),
    number: /\d/.test(pw),
    special: /[^A-Za-z0-9]/.test(pw),
  };
  const score = Object.values(checks).filter(Boolean).length;
  let label: 'Too Weak' | 'Fair' | 'Good' | 'Strong' = 'Too Weak';
  let barColor = 'bg-rose-500';
  if (score >= 5) {
    label = 'Strong';
    barColor = 'bg-emerald-400';
  } else if (score === 4) {
    label = 'Good';
    barColor = 'bg-[#13AAFF]';
  } else if (score === 3) {
    label = 'Fair';
    barColor = 'bg-amber-400';
  }
  return { checks, score, label, barColor };
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 5.04c1.9 0 3.6.65 4.94 1.93l3.7-3.7C18.4 1.18 15.48 0 12 0 7.31 0 3.25 2.69 1.27 6.62l4.3 3.34C6.59 6.91 9.07 5.04 12 5.04z"
      />
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.67-.22-2.46H12v4.66h6.46c-.28 1.5-1.12 2.77-2.38 3.62l3.67 2.85c2.15-1.98 3.77-4.9 3.77-8.67z"
      />
      <path
        fill="#FBBC05"
        d="M5.57 14.04A7.18 7.18 0 0 1 5.2 12c0-.71.13-1.4.37-2.04L1.27 6.62A11.96 11.96 0 0 0 0 12c0 1.93.46 3.76 1.27 5.38l4.3-3.34z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.95-2.9l-3.67-2.85c-1.07.72-2.45 1.15-4.28 1.15-2.93 0-5.41-1.87-6.43-4.92l-4.3 3.34C3.25 21.31 7.31 24 12 24z"
      />
    </svg>
  );
}

export function AuthPage({ initialMode = 'signin' }: AuthPageProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { login, signup, isAuthenticated } = useAuth();

  const initialResetToken = searchParams.get('resetToken') ?? '';
  const initialOAuthError = searchParams.get('oauthError') ?? '';

  const [mode, setMode] = useState<AuthViewMode>(
    initialResetToken ? 'reset' : initialMode
  );
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState(initialResetToken);
  const [rememberMe, setRememberMe] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    initialOAuthError ? { type: 'error', text: initialOAuthError } : null
  );
  const [providers, setProviders] = useState<OAuthProvidersStatus>({
    google: false,
  });

  useEffect(() => {
    if (!initialResetToken && !initialOAuthError) {
      setMode(initialMode);
      setFeedback(null);
    }
  }, [initialMode, initialResetToken, initialOAuthError]);

  useEffect(() => {
    let active = true;
    authService
      .getProviders()
      .then((res) => {
        if (active) setProviders(res.providers);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
      navigate(fromPath ?? '/mission-control', { replace: true });
    }
  }, [isAuthenticated, navigate, location.state]);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const switchMode = (nextMode: AuthViewMode) => {
    setMode(nextMode);
    setFeedback(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!email.trim() || !password) {
      setFeedback({ type: 'error', text: 'Please enter both your email address and password.' });
      return;
    }

    setSubmitting(true);
    try {
      const loggedIn = await login({ email: email.trim(), password, rememberMe });
      const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
      navigate(
        fromPath ?? (loggedIn.onboardingCompleted ? '/mission-control' : '/onboarding'),
        { replace: true }
      );
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to sign in. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (fullName.trim().length < 2) {
      setFeedback({ type: 'error', text: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFeedback({ type: 'error', text: 'Please enter a valid email address.' });
      return;
    }
    if (strength.score < 5) {
      setFeedback({
        type: 'error',
        text: 'Password must be at least 8 characters and include uppercase, lowercase, number, and symbol.',
      });
      return;
    }
    if (password !== confirmPassword) {
      setFeedback({ type: 'error', text: 'Passwords do not match.' });
      return;
    }
    if (!acceptTerms) {
      setFeedback({ type: 'error', text: 'Please accept the Terms of Use and Privacy Policy.' });
      return;
    }

    setSubmitting(true);
    try {
      await signup({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        confirmPassword,
        acceptTerms,
      });
      navigate('/onboarding', { replace: true });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to create account.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFeedback({ type: 'error', text: 'Please enter a valid email address.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await authService.forgotPassword(email.trim());
      if (res.devResetToken) {
        setResetToken(res.devResetToken);
        setMode('reset');
        setFeedback({
          type: 'success',
          text: `${res.message} Development reset token loaded below so you can complete the reset.`,
        });
      } else {
        setFeedback({ type: 'success', text: res.message });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit password reset request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!resetToken.trim()) {
      setFeedback({ type: 'error', text: 'Reset token is required.' });
      return;
    }
    if (strength.score < 5) {
      setFeedback({
        type: 'error',
        text: 'New password must be at least 8 characters with uppercase, lowercase, number, and symbol.',
      });
      return;
    }
    if (password !== confirmPassword) {
      setFeedback({ type: 'error', text: 'Passwords do not match.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await authService.resetPassword({
        token: resetToken.trim(),
        password,
        confirmPassword,
      });
      setMode('signin');
      setPassword('');
      setConfirmPassword('');
      setResetToken('');
      setFeedback({ type: 'success', text: res.message });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Password reset failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = () => {
    if (providers.google) {
      window.location.href = '/api/auth/oauth/google';
      return;
    }
    setFeedback({
      type: 'error',
      text: 'Google sign-in requires GOOGLE_CLIENT_ID configured in backend/.env. Use Email & Password to sign in now.',
    });
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-x-clip bg-[#020713] text-[#EEF6FF]">
      <AuthStaticBackdrop />

      <header className="relative z-20 flex w-full items-center justify-between px-5 py-4 sm:px-8 lg:px-10">
        <Link
          to="/"
          className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF]"
          aria-label="SatGuard AI Home"
        >
          <SatGuardLogo />
        </Link>

        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-full border border-[#153E63] bg-[#040F20]/85 px-4 py-2 text-xs font-medium text-[#EEF6FF] backdrop-blur-md transition-colors hover:border-[#13AAFF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF] sm:text-sm"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[#91A9C1]" aria-hidden="true" />
          <span>Back to Home</span>
        </Link>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-[1380px] flex-1 items-center px-5 py-6 sm:px-8 lg:px-12">
        <div className="grid w-full items-center gap-10 lg:grid-cols-12 lg:gap-8">
          <div className="relative lg:col-span-6">
            <div
              className="pointer-events-none absolute -inset-6 -z-10 rounded-3xl opacity-75 blur-2xl"
              style={{
                background:
                  'radial-gradient(ellipse at 35% 50%, rgba(2, 7, 19, 0.85) 0%, rgba(2, 7, 19, 0.4) 55%, transparent 80%)',
              }}
              aria-hidden="true"
            />
            <p className="font-display text-2xl font-semibold tracking-tight text-[#EEF6FF] drop-shadow-[0_2px_14px_rgba(2,7,19,0.95)] sm:text-3xl">
              Welcome to
            </p>
            <h1 className="mt-1 font-display text-5xl font-bold leading-[1.03] tracking-tight text-[#EEF6FF] drop-shadow-[0_4px_24px_rgba(2,7,19,0.95)] sm:text-6xl lg:text-[64px]">
              SatGuard <span className="text-[#13AAFF]">AI</span>
            </h1>

            <p className="mt-4 max-w-md text-lg leading-snug text-[#EEF6FF]/95 drop-shadow-[0_2px_14px_rgba(2,7,19,0.95)] sm:text-[21px]">
              {mode === 'signup' ? (
                <>
                  Create your account to begin your
                  <br />
                  journey in Satellite Intelligence
                </>
              ) : (
                <>
                  Sign in to continue your journey in
                  <br />
                  Satellite Intelligence
                </>
              )}
            </p>

            <div className="mt-8 grid max-w-xl grid-cols-2 gap-2.5 sm:grid-cols-4">
              {FEATURE_HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="flex items-center gap-2 rounded-xl border border-[#1B4F82]/90 bg-[#041124]/88 px-2.5 py-2.5 shadow-[inset_0_1px_0_rgba(19,170,255,0.18)] backdrop-blur-md"
                  >
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#1E5C94] bg-[#061830]">
                      <Icon className={`h-3.5 w-3.5 ${item.colorClass}`} aria-hidden="true" />
                    </div>
                    <span className="text-[11px] font-medium leading-tight text-[#EEF6FF]">
                      {item.label}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-7 flex max-w-xl items-center gap-4">
              <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-[#1B4F82] to-[#13AAFF]/50" />
              <p className="text-xs italic tracking-wide text-[#B2C6DA] drop-shadow-[0_2px_8px_rgba(2,7,19,0.95)]">
                &ldquo;Smarter Space. Safer Tomorrow.&rdquo;
              </p>
              <div className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-[#1B4F82] to-[#13AAFF]/50" />
            </div>
          </div>

          <div className="flex justify-center lg:col-span-6 lg:justify-end">
            <div className="relative w-full max-w-[460px]">
              <div
                className="relative bg-[#030C1B]/90 p-6 shadow-[0_0_55px_rgba(19,170,255,0.22)] backdrop-blur-xl sm:p-8"
                style={{
                  clipPath:
                    'polygon(20px 0, calc(100% - 20px) 0, 100% 20px, 100% calc(100% - 20px), calc(100% - 20px) 100%, 20px 100%, 0 calc(100% - 20px), 0 20px)',
                }}
              >
                <svg
                  viewBox="0 0 460 540"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  aria-hidden="true"
                >
                  <polygon
                    points="20,1.5 440,1.5 458.5,20 458.5,520 440,538.5 20,538.5 1.5,520 1.5,20"
                    fill="none"
                    stroke="#13AAFF"
                    strokeOpacity="0.72"
                    strokeWidth="2"
                  />
                  <polyline
                    points="135,1.5 148,10 312,10 325,1.5"
                    fill="none"
                    stroke="#60D2FF"
                    strokeWidth="2.5"
                  />
                  <polyline
                    points="135,538.5 148,530 312,530 325,538.5"
                    fill="none"
                    stroke="#60D2FF"
                    strokeWidth="2.5"
                  />
                  <line x1="2" y1="150" x2="2" y2="390" stroke="#13AAFF" strokeWidth="3.5" />
                  <line x1="458" y1="150" x2="458" y2="390" stroke="#13AAFF" strokeWidth="3.5" />
                </svg>

                {(mode === 'signin' || mode === 'signup') && (
                  <div
                    role="tablist"
                    aria-label="Authentication mode"
                    className="grid grid-cols-2 rounded-full border border-[#153E63] bg-[#040E1E]/90 p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'signin'}
                      onClick={() => switchMode('signin')}
                      className={`flex items-center justify-center gap-2 rounded-full py-2.5 text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF] ${
                        mode === 'signin'
                          ? 'bg-gradient-to-r from-[#0755DB] to-[#13AAFF] text-[#EEF6FF] shadow-[0_0_22px_rgba(19,170,255,0.5)]'
                          : 'text-[#91A9C1] hover:text-[#EEF6FF]'
                      }`}
                    >
                      <User className="h-4 w-4" aria-hidden="true" />
                      <span>Sign In</span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'signup'}
                      onClick={() => switchMode('signup')}
                      className={`flex items-center justify-center gap-2 rounded-full py-2.5 text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF] ${
                        mode === 'signup'
                          ? 'bg-gradient-to-r from-[#0755DB] to-[#13AAFF] text-[#EEF6FF] shadow-[0_0_22px_rgba(19,170,255,0.5)]'
                          : 'text-[#91A9C1] hover:text-[#EEF6FF]'
                      }`}
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      <span>Sign Up</span>
                    </button>
                  </div>
                )}

                <div className="mt-6 text-center">
                  <h2 className="font-display text-[26px] font-bold tracking-tight text-[#EEF6FF]">
                    {mode === 'signin' && 'Welcome Back'}
                    {mode === 'signup' && 'Create Account'}
                    {mode === 'forgot' && 'Reset Password'}
                    {mode === 'reset' && 'Set New Password'}
                  </h2>
                  <p className="mt-1 text-xs text-[#91A9C1]">
                    {mode === 'signin' && 'Sign in to access your mission control'}
                    {mode === 'signup' && 'Register to access your mission control'}
                    {mode === 'forgot' && 'Enter your registered email to receive reset instructions'}
                    {mode === 'reset' && 'Enter your reset token and choose a strong password'}
                  </p>
                </div>

                {mode === 'signin' && (
                  <form onSubmit={handleSignIn} className="mt-6 space-y-3.5" noValidate>
                    <div className="flex items-center gap-3 rounded-xl border border-[#153E63] bg-[#040F21]/92 px-3.5 py-3 transition-colors focus-within:border-[#13AAFF]">
                      <Mail className="h-4 w-4 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                      <label htmlFor="signin-email" className="sr-only">
                        Email Address
                      </label>
                      <input
                        id="signin-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Email Address"
                        className="w-full bg-transparent text-sm text-[#EEF6FF] placeholder:text-[#91A9C1] focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-3 rounded-xl border border-[#153E63] bg-[#040F21]/92 px-3.5 py-3 transition-colors focus-within:border-[#13AAFF]">
                      <Lock className="h-4 w-4 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                      <label htmlFor="signin-password" className="sr-only">
                        Password
                      </label>
                      <input
                        id="signin-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        className="w-full bg-transparent text-sm text-[#EEF6FF] placeholder:text-[#91A9C1] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="text-[#91A9C1] transition-colors hover:text-[#EEF6FF] focus:outline-none"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-0.5 text-xs">
                      <label className="flex cursor-pointer items-center gap-2 text-[#91A9C1]">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-[#153E63] bg-[#061529] text-[#13AAFF] focus:ring-[#13AAFF]"
                        />
                        <span>Remember me</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="font-medium text-[#13AAFF] transition-colors hover:text-[#EEF6FF]"
                      >
                        Forgot Password?
                      </button>
                    </div>

                    {feedback && (
                      <div
                        role="alert"
                        className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                          feedback.type === 'error'
                            ? 'border-rose-500/45 bg-rose-500/10 text-rose-200'
                            : 'border-emerald-400/45 bg-emerald-500/10 text-emerald-200'
                        }`}
                      >
                        {feedback.type === 'success' && (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>{feedback.text}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="sg-primary-btn mt-1 flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold text-[#EEF6FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF] disabled:opacity-60"
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Rocket className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
                    </button>
                  </form>
                )}

                {mode === 'signup' && (
                  <form onSubmit={handleSignUp} className="mt-6 space-y-3" noValidate>
                    <div className="flex items-center gap-3 rounded-xl border border-[#153E63] bg-[#040F21]/92 px-3.5 py-2.5 transition-colors focus-within:border-[#13AAFF]">
                      <User className="h-4 w-4 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                      <label htmlFor="signup-fullname" className="sr-only">
                        Full Name
                      </label>
                      <input
                        id="signup-fullname"
                        type="text"
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Full Name"
                        className="w-full bg-transparent text-sm text-[#EEF6FF] placeholder:text-[#91A9C1] focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-3 rounded-xl border border-[#153E63] bg-[#040F21]/92 px-3.5 py-2.5 transition-colors focus-within:border-[#13AAFF]">
                      <Mail className="h-4 w-4 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                      <label htmlFor="signup-email" className="sr-only">
                        Email Address
                      </label>
                      <input
                        id="signup-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Email Address"
                        className="w-full bg-transparent text-sm text-[#EEF6FF] placeholder:text-[#91A9C1] focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center gap-3 rounded-xl border border-[#153E63] bg-[#040F21]/92 px-3.5 py-2.5 transition-colors focus-within:border-[#13AAFF]">
                        <Lock className="h-4 w-4 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                        <label htmlFor="signup-password" className="sr-only">
                          Password
                        </label>
                        <input
                          id="signup-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Password"
                          className="w-full bg-transparent text-sm text-[#EEF6FF] placeholder:text-[#91A9C1] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="text-[#91A9C1] transition-colors hover:text-[#EEF6FF] focus:outline-none"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      {password.length > 0 && (
                        <div className="mt-2 space-y-1.5">
                          <div className="grid grid-cols-5 gap-1">
                            {[1, 2, 3, 4, 5].map((idx) => (
                              <span
                                key={idx}
                                className={`h-1 rounded-full transition-colors ${
                                  strength.score >= idx ? strength.barColor : 'bg-[#153E63]/50'
                                }`}
                              />
                            ))}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-[#91A9C1]">
                            <span>Password strength: {strength.label}</span>
                            <span>8+ chars, A-z, 0-9, symbol</span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-3 rounded-xl border border-[#153E63] bg-[#040F21]/92 px-3.5 py-2.5 transition-colors focus-within:border-[#13AAFF]">
                      <Lock className="h-4 w-4 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                      <label htmlFor="signup-confirm-password" className="sr-only">
                        Confirm Password
                      </label>
                      <input
                        id="signup-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Confirm Password"
                        className="w-full bg-transparent text-sm text-[#EEF6FF] placeholder:text-[#91A9C1] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        className="text-[#91A9C1] transition-colors hover:text-[#EEF6FF] focus:outline-none"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-xs text-[#91A9C1]">
                      <input
                        type="checkbox"
                        checked={acceptTerms}
                        onChange={(e) => setAcceptTerms(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-[#153E63] bg-[#061529] text-[#13AAFF] focus:ring-[#13AAFF]"
                      />
                      <span>
                        I accept the{' '}
                        <Link to="/legal/terms" className="text-[#13AAFF] hover:underline">
                          Terms
                        </Link>{' '}
                        and{' '}
                        <Link to="/legal/privacy" className="text-[#13AAFF] hover:underline">
                          Privacy Policy
                        </Link>
                      </span>
                    </label>

                    {feedback && (
                      <div
                        role="alert"
                        className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                          feedback.type === 'error'
                            ? 'border-rose-500/45 bg-rose-500/10 text-rose-200'
                            : 'border-emerald-400/45 bg-emerald-500/10 text-emerald-200'
                        }`}
                      >
                        <span>{feedback.text}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="sg-primary-btn mt-1 flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold text-[#EEF6FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF] disabled:opacity-60"
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Rocket className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{submitting ? 'Creating Account...' : 'Create Account'}</span>
                    </button>
                  </form>
                )}

                {mode === 'forgot' && (
                  <form onSubmit={handleForgotPassword} className="mt-6 space-y-4" noValidate>
                    <div className="flex items-center gap-3 rounded-xl border border-[#153E63] bg-[#040F21]/92 px-3.5 py-3 transition-colors focus-within:border-[#13AAFF]">
                      <Mail className="h-4 w-4 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                      <label htmlFor="forgot-email" className="sr-only">
                        Email Address
                      </label>
                      <input
                        id="forgot-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Email Address"
                        className="w-full bg-transparent text-sm text-[#EEF6FF] placeholder:text-[#91A9C1] focus:outline-none"
                      />
                    </div>

                    {feedback && (
                      <div
                        role="alert"
                        className={`rounded-xl border px-3 py-2 text-xs ${
                          feedback.type === 'error'
                            ? 'border-rose-500/45 bg-rose-500/10 text-rose-200'
                            : 'border-emerald-400/45 bg-emerald-500/10 text-emerald-200'
                        }`}
                      >
                        {feedback.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="sg-primary-btn flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold text-[#EEF6FF] disabled:opacity-60"
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                      <span>{submitting ? 'Sending...' : 'Send Reset Instructions'}</span>
                    </button>

                    <div className="flex justify-between text-xs text-[#91A9C1]">
                      <button
                        type="button"
                        onClick={() => switchMode('signin')}
                        className="hover:text-[#13AAFF]"
                      >
                        ← Back to Sign In
                      </button>
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="text-[#13AAFF] hover:text-[#EEF6FF]"
                      >
                        Have a reset token?
                      </button>
                    </div>
                  </form>
                )}

                {mode === 'reset' && (
                  <form onSubmit={handleResetPassword} className="mt-6 space-y-3" noValidate>
                    <div className="flex items-center gap-3 rounded-xl border border-[#153E63] bg-[#040F21]/92 px-3.5 py-2.5 transition-colors focus-within:border-[#13AAFF]">
                      <KeyRound className="h-4 w-4 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                      <label htmlFor="reset-token" className="sr-only">
                        Reset Token
                      </label>
                      <input
                        id="reset-token"
                        type="text"
                        value={resetToken}
                        onChange={(e) => setResetToken(e.target.value)}
                        placeholder="Reset Token"
                        className="w-full bg-transparent text-xs font-mono text-[#EEF6FF] placeholder:text-[#91A9C1] focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-3 rounded-xl border border-[#153E63] bg-[#040F21]/92 px-3.5 py-2.5 transition-colors focus-within:border-[#13AAFF]">
                      <Lock className="h-4 w-4 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                      <label htmlFor="reset-password" className="sr-only">
                        New Password
                      </label>
                      <input
                        id="reset-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="New Password"
                        className="w-full bg-transparent text-sm text-[#EEF6FF] placeholder:text-[#91A9C1] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="text-[#91A9C1] hover:text-[#EEF6FF]"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>

                    <div className="flex items-center gap-3 rounded-xl border border-[#153E63] bg-[#040F21]/92 px-3.5 py-2.5 transition-colors focus-within:border-[#13AAFF]">
                      <Lock className="h-4 w-4 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                      <label htmlFor="reset-confirm" className="sr-only">
                        Confirm New Password
                      </label>
                      <input
                        id="reset-confirm"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Confirm New Password"
                        className="w-full bg-transparent text-sm text-[#EEF6FF] placeholder:text-[#91A9C1] focus:outline-none"
                      />
                    </div>

                    {feedback && (
                      <div
                        role="alert"
                        className={`rounded-xl border px-3 py-2 text-xs ${
                          feedback.type === 'error'
                            ? 'border-rose-500/45 bg-rose-500/10 text-rose-200'
                            : 'border-emerald-400/45 bg-emerald-500/10 text-emerald-200'
                        }`}
                      >
                        {feedback.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="sg-primary-btn flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold text-[#EEF6FF] disabled:opacity-60"
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                      <span>{submitting ? 'Updating...' : 'Update Password'}</span>
                    </button>

                    <div className="text-center text-xs text-[#91A9C1]">
                      <button
                        type="button"
                        onClick={() => switchMode('signin')}
                        className="hover:text-[#13AAFF]"
                      >
                        ← Return to Sign In
                      </button>
                    </div>
                  </form>
                )}

                {(mode === 'signin' || mode === 'signup') && (
                  <>
                    <div className="my-5 flex items-center gap-3 text-xs text-[#91A9C1]">
                      <div className="h-[1px] flex-1 bg-[#153E63]/80" />
                      <span>or</span>
                      <div className="h-[1px] flex-1 bg-[#153E63]/80" />
                    </div>

                    <button
                      type="button"
                      onClick={handleGoogleClick}
                      className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#153E63] bg-[#041022]/90 px-4 py-2.5 text-sm font-semibold text-[#EEF6FF] transition-colors hover:border-[#13AAFF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF]"
                    >
                      <GoogleIcon />
                      <span>Continue with Google</span>
                    </button>
                  </>
                )}

                {(mode === 'signin' || mode === 'signup') && (
                  <p className="mt-5 text-center text-xs text-[#91A9C1]">
                    {mode === 'signin' ? (
                      <>
                        Don&apos;t have an account?{' '}
                        <button
                          type="button"
                          onClick={() => switchMode('signup')}
                          className="inline-flex items-center gap-1 font-semibold text-[#13AAFF] hover:text-[#EEF6FF]"
                        >
                          <span>Create Account</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </>
                    ) : (
                      <>
                        Already have an account?{' '}
                        <button
                          type="button"
                          onClick={() => switchMode('signin')}
                          className="inline-flex items-center gap-1 font-semibold text-[#13AAFF] hover:text-[#EEF6FF]"
                        >
                          <span>Sign In</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-20 border-t border-[#153E63]/70 bg-[#020713]/85 backdrop-blur-md">
        <div className="flex w-full flex-col items-center justify-between gap-2 px-5 py-3 text-[11px] text-[#91A9C1] sm:flex-row sm:px-8 lg:px-10">
          <div className="flex items-center gap-2.5">
            <Radar className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
            <span className="font-display font-semibold text-[#EEF6FF]">SatGuard AI</span>
            <span className="text-[#153E63]" aria-hidden="true">
              |
            </span>
            <span>Aerospace Intelligence Platform</span>
          </div>

          <p className="text-center text-[#91A9C1]">
            Trusted by Space Research &amp; Innovation
          </p>

          <div className="flex items-center gap-2.5">
            <span className="sg-status-dot h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            <span className="font-medium text-[#EEF6FF]">System Online</span>
            <span className="text-[#153E63]" aria-hidden="true">
              |
            </span>
            <span>v1.0.0</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
