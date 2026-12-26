import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Cpu,
  Globe,
  Orbit,
  ShieldCheck,
} from 'lucide-react';

const WORKFLOW_STAGES = [
  {
    step: 1,
    title: 'Observe',
    subtitle: 'Gather data',
    to: '/orbital-intelligence',
    icon: Globe,
  },
  {
    step: 2,
    title: 'Monitor',
    subtitle: 'Track systems',
    to: '/telemetry-intelligence',
    icon: Orbit,
  },
  {
    step: 3,
    title: 'Analyze',
    subtitle: 'Detect anomalies',
    to: '/anomaly-detection',
    icon: Cpu,
  },
  {
    step: 4,
    title: 'Diagnose',
    subtitle: 'Assess risks',
    to: '/fault-diagnosis',
    icon: ShieldCheck,
  },
  {
    step: 5,
    title: 'Protect',
    subtitle: 'Ensure mission safety',
    to: '/predictive-health',
    icon: BarChart3,
  },
];

export function MissionWorkflowPanel() {
  return (
    <section
      aria-label="Mission Workflow"
      className="sg-glass-panel flex flex-col justify-between rounded-2xl p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-[#EEF6FF] sm:text-base">
            Mission Workflow
          </h2>
        </div>
        <span className="text-[11px] text-[#91A9C1]">
          Select any stage to launch its intelligence module
        </span>
      </div>

      <div className="relative mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5 sm:gap-2">
        <svg
          className="pointer-events-none absolute left-[10%] right-[10%] top-[14px] hidden h-4 w-[80%] sm:block"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <line
            x1="0"
            y1="8"
            x2="100%"
            y2="8"
            stroke="#13AAFF"
            strokeOpacity="0.45"
            strokeWidth="2"
            className="sg-flow-line"
          />
        </svg>

        {WORKFLOW_STAGES.map((stage) => {
          const Icon = stage.icon;
          return (
            <Link
              key={stage.step}
              to={stage.to}
              className="group relative flex flex-col items-center rounded-xl border border-transparent p-2 text-center transition hover:border-[#13AAFF]/45 hover:bg-[#07182B]/70"
            >
              <span className="relative z-10 flex h-7 w-7 items-center justify-center rounded-full border border-[#13AAFF]/70 bg-[#0755DB] font-mono text-xs font-bold text-[#EEF6FF] shadow-[0_0_16px_rgba(19,170,255,0.45)] transition group-hover:scale-110">
                {stage.step}
              </span>

              <div className="mt-2.5 flex h-10 w-10 items-center justify-center rounded-xl border border-[#153E63] bg-[#061326] text-[#7AD6FF] transition group-hover:border-[#13AAFF] group-hover:text-[#EEF6FF]">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>

              <span className="mt-2 font-display text-xs font-semibold text-[#EEF6FF] group-hover:text-[#7AD6FF]">
                {stage.title}
              </span>
              <span className="mt-0.5 text-[11px] text-[#91A9C1]">
                {stage.subtitle}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
