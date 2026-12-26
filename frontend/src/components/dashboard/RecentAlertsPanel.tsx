import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bell,
  Info,
  X,
} from 'lucide-react';
import type { MissionAlert } from '../../types/mission';
import { DataClassificationBadge } from './DataClassificationBadge';

interface RecentAlertsPanelProps {
  alerts: MissionAlert[];
  isLoading: boolean;
}

function formatUtcTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toISOString().slice(11, 16)} UTC`;
}

export function RecentAlertsPanel({ alerts, isLoading }: RecentAlertsPanelProps) {
  const [activeAlert, setActiveAlert] = useState<MissionAlert | null>(null);

  return (
    <section
      aria-label="Recent Alerts"
      className="sg-glass-panel relative flex flex-col justify-between rounded-2xl p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-[#EEF6FF] sm:text-base">
            Recent Alerts
          </h2>
        </div>

        <Link
          to="/alert-center"
          className="inline-flex items-center gap-1 rounded-full border border-[#153E63] bg-[#061326] px-2.5 py-1 text-[11px] font-medium text-[#EEF6FF] transition hover:border-[#13AAFF] hover:text-[#7AD6FF]"
        >
          <span>View All</span>
          <ArrowRight className="h-3 w-3 text-[#13AAFF]" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-3 flex-1 space-y-2.5">
        {isLoading && alerts.length === 0 ? (
          <div className="space-y-2">
            <div className="h-14 animate-pulse rounded-xl bg-[#061326]" />
            <div className="h-14 animate-pulse rounded-xl bg-[#061326]" />
            <div className="h-14 animate-pulse rounded-xl bg-[#061326]" />
          </div>
        ) : alerts.length === 0 ? (
          <div className="flex h-36 flex-col items-center justify-center rounded-xl border border-[#153E63]/65 bg-[#061326]/70 p-4 text-center text-xs text-[#91A9C1]">
            No alerts triggered by current threshold rules.
          </div>
        ) : (
          alerts.slice(0, 3).map((alert) => {
            const isCritical = alert.severity === 'Critical';
            const isWarning = alert.severity === 'Warning';
            const Icon = isCritical
              ? AlertCircle
              : isWarning
                ? AlertTriangle
                : Info;

            const iconBg = isCritical
              ? 'bg-rose-500/20 text-rose-400 border-rose-500/35'
              : isWarning
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/35'
                : 'bg-[#13AAFF]/20 text-[#7AD6FF] border-[#13AAFF]/35';

            const pillClass = isCritical
              ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
              : isWarning
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : 'bg-sky-500/20 text-sky-300 border-sky-500/40';

            return (
              <button
                key={alert.id}
                type="button"
                onClick={() => setActiveAlert(alert)}
                className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-[#153E63]/75 bg-[#061326]/80 p-2.5 text-left transition hover:border-[#13AAFF]/60 hover:bg-[#091D38]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${iconBg}`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#EEF6FF]">
                      {alert.title}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#91A9C1]">
                      <span className="truncate">{alert.affectedTarget}</span>
                      <span>·</span>
                      <span className="font-mono">{formatUtcTime(alert.timestamp)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${pillClass}`}
                  >
                    {alert.severity}
                  </span>
                  <DataClassificationBadge classification={alert.classification} compact />
                </div>
              </button>
            );
          })
        )}
      </div>

      {activeAlert && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Alert Details"
          className="absolute inset-3 z-20 flex flex-col justify-between rounded-xl border border-[#13AAFF]/60 bg-[#040E1E]/95 p-4 shadow-2xl backdrop-blur-md"
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <DataClassificationBadge classification={activeAlert.classification} />
                <h3 className="font-display text-sm font-bold text-[#EEF6FF]">
                  {activeAlert.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveAlert(null)}
                aria-label="Close alert details"
                className="rounded-lg border border-[#153E63] p-1 text-[#91A9C1] hover:text-[#EEF6FF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-[#91A9C1]">Target:</dt>
                <dd className="text-right font-medium text-[#EEF6FF]">
                  {activeAlert.affectedTarget}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#91A9C1]">Rule:</dt>
                <dd className="text-right font-mono text-[#7AD6FF]">{activeAlert.rule}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#91A9C1]">Timestamp:</dt>
                <dd className="text-right font-mono text-[#EEF6FF]">
                  {activeAlert.timestamp}
                </dd>
              </div>
            </dl>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <Link
              to="/alert-center"
              className="rounded-lg bg-[#0755DB] px-3 py-1.5 text-xs font-semibold text-[#EEF6FF] hover:bg-[#13AAFF]"
            >
              Inspect in Alert Center →
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
