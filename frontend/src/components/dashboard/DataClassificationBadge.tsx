import type { DataClassification } from '../../types/mission';

interface DataClassificationBadgeProps {
  classification: DataClassification;
  compact?: boolean;
  className?: string;
}

const CLASSIFICATION_STYLES: Record<
  DataClassification,
  { label: string; shortLabel: string; style: string; title: string }
> = {
  REAL_PUBLIC_DATA: {
    label: 'REAL_PUBLIC_DATA',
    shortLabel: 'REAL PUBLIC',
    style: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300',
    title: 'Published public aerospace catalog or Earth observation source',
  },
  HISTORICAL_REAL_DATA: {
    label: 'HISTORICAL_REAL_DATA',
    shortLabel: 'HISTORICAL REAL',
    style: 'border-sky-400/35 bg-sky-500/12 text-sky-300',
    title: 'Archived historical mission dataset',
  },
  OPERATOR_SUPPLIED_ORBIT_DATA: {
    label: 'OPERATOR_SUPPLIED_ORBIT_DATA',
    shortLabel: 'OPERATOR DATA',
    style: 'border-teal-400/35 bg-teal-500/12 text-teal-300',
    title: 'Operator-imported telemetry or mission dataset',
  },
  DERIVED_DATA: {
    label: 'DERIVED_DATA',
    shortLabel: 'DERIVED SGP4',
    style: 'border-cyan-400/40 bg-[#13AAFF]/12 text-[#7AD6FF]',
    title: 'Computed mathematically (e.g., SGP4 orbital propagation from TLEs)',
  },
  SIMULATED_DATA: {
    label: 'SIMULATED_DATA',
    shortLabel: 'SIMULATED',
    style: 'border-amber-400/40 bg-amber-500/12 text-amber-300',
    title: 'Simulated benchmark telemetry or scenario data',
  },
  AI_ESTIMATE: {
    label: 'AI_ESTIMATE',
    shortLabel: 'AI ESTIMATE',
    style: 'border-violet-400/40 bg-violet-500/12 text-violet-300',
    title: 'Model-assisted estimate, not a confirmed physical failure',
  },
  UNAVAILABLE_DATA: {
    label: 'UNAVAILABLE_DATA',
    shortLabel: 'UNAVAILABLE',
    style: 'border-rose-400/40 bg-rose-500/12 text-rose-300',
    title: 'Data source unreachable or live feed not connected',
  },
};

export function DataClassificationBadge({
  classification,
  compact = false,
  className = '',
}: DataClassificationBadgeProps) {
  const meta = CLASSIFICATION_STYLES[classification];

  return (
    <span
      title={meta.title}
      className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${meta.style} ${className}`}
    >
      {compact ? meta.shortLabel : meta.label}
    </span>
  );
}
