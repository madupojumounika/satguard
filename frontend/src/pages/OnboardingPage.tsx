import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Loader2, Rocket } from 'lucide-react';
import { SatGuardLogo } from '../components/SatGuardLogo';
import { useAuth } from '../context/AuthContext';

const MISSION_FOCUS_OPTIONS = [
  'Orbital Visualization & Tracking',
  'Telemetry Anomaly Detection',
  'Digital Twin Diagnostics',
  'Research & Dataset Benchmarking',
];

export function OnboardingPage() {
  const { user, completeOnboarding } = useAuth();
  const navigate = useNavigate();
  const [missionFocus, setMissionFocus] = useState(MISSION_FOCUS_OPTIONS[0]);
  const [organization, setOrganization] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleContinue = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await completeOnboarding({ missionFocus, organization: organization.trim() });
      navigate('/mission-control', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save onboarding preferences.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#020713] px-4 py-8 text-[#EEF6FF] sm:px-6 lg:px-8">
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between">
        <SatGuardLogo />
        <span className="rounded-full border border-[#153E63] bg-[#07182B] px-3 py-1 text-xs text-[#13AAFF]">
          Operator Onboarding
        </span>
      </header>

      <main className="mx-auto my-10 w-full max-w-xl">
        <div className="sg-glass-panel rounded-3xl p-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#153E63] bg-[#061326] px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-[#13AAFF]">
            <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mission Setup</span>
          </div>

          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-[#EEF6FF]">
            Welcome aboard, {user?.fullName ?? 'Operator'}
          </h1>
          <p className="mt-2 text-sm text-[#91A9C1]">
            Configure your primary workspace focus before launching Mission Control.
          </p>

          <form onSubmit={handleContinue} className="mt-6 space-y-5">
            <div>
              <span className="block text-xs font-semibold uppercase tracking-wider text-[#91A9C1]">
                Primary Mission Focus
              </span>
              <div className="mt-2.5 grid grid-cols-1 gap-2.5">
                {MISSION_FOCUS_OPTIONS.map((option) => {
                  const selected = missionFocus === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setMissionFocus(option)}
                      className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                        selected
                          ? 'border-[#13AAFF] bg-[#0B2340] text-[#EEF6FF]'
                          : 'border-[#153E63] bg-[#061326] text-[#91A9C1] hover:text-[#EEF6FF]'
                      }`}
                    >
                      <span>{option}</span>
                      {selected && (
                        <CheckCircle2 className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="onboarding-org"
                className="block text-xs font-semibold uppercase tracking-wider text-[#91A9C1]"
              >
                Team / Research Group (Optional)
              </label>
              <input
                id="onboarding-org"
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="e.g., Orbital Telemetry Lab"
                className="mt-2 w-full rounded-xl border border-[#153E63] bg-[#061529] px-4 py-2.5 text-sm text-[#EEF6FF] placeholder:text-[#91A9C1]/65 focus:border-[#13AAFF] focus:outline-none"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/45 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="sg-primary-btn flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold text-[#EEF6FF] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{saving ? 'Saving Preferences...' : 'Launch Mission Control'}</span>
              {!saving && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            </button>
          </form>
        </div>
      </main>

      <footer className="text-center text-xs text-[#91A9C1]">
        SatGuard AI · Authenticated Session Onboarding
      </footer>
    </div>
  );
}
