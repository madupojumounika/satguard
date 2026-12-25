import type { ComponentType } from 'react';
import { Clock, Globe2, Rocket, Satellite } from 'lucide-react';

interface HighlightItem {
  label: string;
  tag: string;
  summary: string;
  icon: ComponentType<{ className?: string }>;
}

const HIGHLIGHTS: HighlightItem[] = [
  {
    label: 'Satellite intelligence.',
    tag: 'Telemetry Context',
    summary: 'Structured subsystem modeling for orbital health & anomaly workflows.',
    icon: Rocket,
  },
  {
    label: 'Orbital visualization.',
    tag: '3D Digital Twin',
    summary: 'Interactive Three.js spatial views of trajectory, attitude, and structure.',
    icon: Satellite,
  },
  {
    label: 'Research datasets.',
    tag: 'Benchmark Ready',
    summary: 'Designed around reproducible benchmark telemetry and illustrative scenarios.',
    icon: Globe2,
  },
  {
    label: 'Continuous analysis workflows.',
    tag: 'Diagnostic Pipeline',
    summary: 'Unified pipeline connecting telemetry inspection to engineering reports.',
    icon: Clock,
  },
];

export function PlatformHighlights() {
  return (
    <section
      aria-label="Platform Highlights"
      className="relative z-10 px-4 py-10 sm:px-6 lg:px-8 lg:py-14"
    >
      <div className="mx-auto max-w-7xl">
        <div className="sg-glass-panel rounded-3xl p-5 sm:p-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="sg-glass-card flex flex-col justify-between rounded-2xl p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="sg-icon-tile flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#13AAFF]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <span className="rounded-full border border-[#153E63] bg-[#061326] px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#91A9C1]">
                      {item.tag}
                    </span>
                  </div>

                  <div className="mt-4">
                    <h3 className="font-display text-lg font-bold capitalize text-[#EEF6FF]">
                      {item.label}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#91A9C1]">
                      {item.summary}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
