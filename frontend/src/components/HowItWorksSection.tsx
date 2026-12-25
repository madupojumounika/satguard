import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';

gsap.registerPlugin(ScrollTrigger);

function ObserveIllustration() {
  return (
    <svg viewBox="0 0 88 56" className="h-14 w-22" aria-hidden="true">
      <path d="M22 44 L34 32 M22 44 L44 44" stroke="#6483A3" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M24 14 A18 18 0 0 0 46 36 Z" fill="#183654" stroke="#85D6FF" strokeWidth="1.4" />
      <line x1="34" y1="26" x2="46" y2="14" stroke="#13AAFF" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="47" cy="13" r="2.2" fill="#13AAFF" />
      <path d="M52 14 A10 10 0 0 1 56 26" fill="none" stroke="#13AAFF" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M57 10 A16 16 0 0 1 63 29" fill="none" stroke="#13AAFF" strokeOpacity="0.55" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function MonitorIllustration() {
  return (
    <svg viewBox="0 0 88 56" className="h-14 w-22" aria-hidden="true">
      <rect x="6" y="18" width="22" height="18" rx="2" fill="#0B3B82" stroke="#13AAFF" strokeWidth="1.2" />
      <rect x="60" y="18" width="22" height="18" rx="2" fill="#0B3B82" stroke="#13AAFF" strokeWidth="1.2" />
      <line x1="28" y1="27" x2="60" y2="27" stroke="#85D6FF" strokeWidth="2" />
      <rect x="35" y="14" width="18" height="26" rx="3" fill="#2A4460" stroke="#9BB8D6" strokeWidth="1.3" />
      <rect x="38" y="20" width="12" height="10" rx="1.5" fill="#DDA13B" />
      <circle cx="44" cy="45" r="2" fill="#13AAFF" />
    </svg>
  );
}

function DetectIllustration() {
  return (
    <svg viewBox="0 0 88 56" className="h-14 w-22" aria-hidden="true">
      <rect x="12" y="8" width="64" height="40" rx="5" fill="#061326" stroke="#153E63" strokeWidth="1.5" />
      <polyline
        fill="none"
        stroke="#13AAFF"
        strokeWidth="1.8"
        points="18,34 29,31 38,35 46,18 54,32 68,28"
      />
      <circle cx="46" cy="18" r="5" fill="#EF4444" fillOpacity="0.25" stroke="#EF4444" strokeWidth="1.4" />
      <circle cx="64" cy="18" r="6" fill="#EF4444" />
      <text x="64" y="21" textAnchor="middle" fill="#EEF6FF" fontSize="8" fontWeight="bold">
        !
      </text>
    </svg>
  );
}

function DiagnoseIllustration() {
  return (
    <svg viewBox="0 0 88 56" className="h-14 w-22" aria-hidden="true">
      <polygon points="44,10 68,20 44,30 20,20" fill="#13AAFF" fillOpacity="0.28" stroke="#13AAFF" strokeWidth="1.2" />
      <polygon points="44,19 68,29 44,39 20,29" fill="#0755DB" fillOpacity="0.32" stroke="#38BDF8" strokeWidth="1.2" />
      <polygon points="44,28 68,38 44,48 20,38" fill="#F59E0B" fillOpacity="0.28" stroke="#FBBF24" strokeWidth="1.2" />
    </svg>
  );
}

function AlertIllustration() {
  return (
    <svg viewBox="0 0 88 56" className="h-14 w-22" aria-hidden="true">
      <circle cx="44" cy="24" r="18" fill="#EF4444" fillOpacity="0.18" />
      <path d="M34 36 C34 22 38 15 44 15 C50 15 54 22 54 36 Z" fill="#EF4444" fillOpacity="0.85" stroke="#FCA5A5" strokeWidth="1.2" />
      <rect x="30" y="36" width="28" height="7" rx="2" fill="#334E68" stroke="#85D6FF" strokeWidth="1" />
      <line x1="44" y1="6" x2="44" y2="11" stroke="#FBBF24" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="25" y1="14" x2="29" y2="18" stroke="#FBBF24" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="63" y1="14" x2="59" y2="18" stroke="#FBBF24" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

interface WorkflowStage {
  step: string;
  title: string;
  bullets: string[];
  explanation: string;
  renderVisual: () => ReactNode;
}

const STAGES: WorkflowStage[] = [
  {
    step: '01',
    title: 'OBSERVE',
    bullets: [
      'Retrieve publicly available orbital information.',
      'Access supported Earth observation imagery.',
      'Display satellite identification and source information.',
    ],
    explanation:
      'Gathers public orbital elements (such as CelesTrak GP records) and supported imagery layers with explicit source provenance rather than assuming live operator ground links.',
    renderVisual: ObserveIllustration,
  },
  {
    step: '02',
    title: 'MONITOR',
    bullets: [
      'Visualize spacecraft telemetry from supported datasets.',
      'Monitor battery, temperature, voltage, current and communication parameters where available.',
      'Show component-level monitoring.',
    ],
    explanation:
      'Maps available telemetry channels onto structured spacecraft subsystems so engineers can inspect temporal trends across power, thermal, and RF assemblies.',
    renderVisual: MonitorIllustration,
  },
  {
    step: '03',
    title: 'DETECT',
    bullets: [
      'Apply AI-based anomaly detection.',
      'Identify unusual telemetry patterns.',
      'Display anomaly timestamps and supporting evidence.',
    ],
    explanation:
      'Evaluates supported multi-channel windows using anomaly scoring models to surface timestamped excursions and signal context for human review.',
    renderVisual: DetectIllustration,
  },
  {
    step: '04',
    title: 'DIAGNOSE',
    bullets: [
      'Investigate affected telemetry channels.',
      'Identify possible fault categories where supported by trained models.',
      'Show confidence and uncertainty.',
    ],
    explanation:
      'Correlates anomalous channels with candidate subsystem fault modes while explicitly reporting model confidence bounds and uncertainty.',
    renderVisual: DiagnoseIllustration,
  },
  {
    step: '05',
    title: 'PREDICT & ALERT',
    bullets: [
      'Assess spacecraft health and potential risks.',
      'Generate alerts based on defined thresholds and model results.',
      'Provide investigation insights.',
    ],
    explanation:
      'Synthesizes threshold rules and model risk estimates into prioritized engineering alerts to support downstream spacecraft investigation.',
    renderVisual: AlertIllustration,
  },
];

export function HowItWorksSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [activeIndex, setActiveIndex] = useState<number>(0);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || reducedMotion) return;

    const ctx = gsap.context(() => {
      const cards = gsap.utils.toArray<HTMLElement>('.sg-stage-card');
      gsap.fromTo(
        cards,
        { opacity: 0.25, y: 20 },
        {
          opacity: 1,
          y: 0,
          duration: 0.55,
          stagger: 0.09,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 75%',
            end: 'top 30%',
            toggleActions: 'play none none reverse',
          },
        }
      );

      if (lineRef.current) {
        gsap.fromTo(
          lineRef.current,
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: el,
              start: 'top 72%',
              end: 'center 45%',
              scrub: 0.6,
            },
          }
        );
      }
    }, el);

    return () => {
      ctx.revert();
    };
  }, [reducedMotion]);

  const activeStage = STAGES[activeIndex] ?? STAGES[0];

  return (
    <section
      id="workflow"
      ref={sectionRef}
      className="relative z-10 px-4 py-16 sm:px-6 lg:px-8 lg:py-24"
    >
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col justify-between gap-4 border-b border-[#153E63]/60 pb-6 lg:flex-row lg:items-end">
          <div>
            <span className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-[#13AAFF]">
              04 / Workflow
            </span>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#EEF6FF] sm:text-4xl">
              From Orbital Data to{' '}
              <span className="text-[#F4B860]">Mission Intelligence</span>
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-[#91A9C1]">
            An integrated intelligence workflow that transforms spacecraft data into actionable
            engineering insights.
          </p>
        </div>

        <div className="relative mt-10">
          <div
            className="pointer-events-none absolute left-10 right-10 top-14 hidden h-[2px] bg-[#153E63]/50 lg:block"
            aria-hidden="true"
          >
            <div
              ref={lineRef}
              className="h-full w-full origin-left bg-gradient-to-r from-[#0755DB] via-[#13AAFF] to-[#F4B860]"
            />
          </div>

          <div
            className="pointer-events-none absolute bottom-6 left-7 top-6 w-[2px] bg-gradient-to-b from-[#13AAFF]/70 via-[#0755DB]/50 to-[#13AAFF]/70 lg:hidden"
            aria-hidden="true"
          />

          <ol className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            {STAGES.map((stage, idx) => {
              const isActive = idx === activeIndex;
              return (
                <li key={stage.step} className="sg-stage-card relative pl-14 lg:pl-0">
                  <span
                    className={`absolute left-[21px] top-7 h-3.5 w-3.5 rounded-full border-2 lg:hidden ${
                      isActive
                        ? 'border-[#13AAFF] bg-[#13AAFF] shadow-[0_0_10px_#13AAFF]'
                        : 'border-[#153E63] bg-[#020713]'
                    }`}
                    aria-hidden="true"
                  />

                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onFocus={() => setActiveIndex(idx)}
                    onClick={() => setActiveIndex(idx)}
                    aria-expanded={isActive}
                    className={`sg-glass-card flex h-full w-full flex-col rounded-2xl p-5 text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF] ${
                      isActive
                        ? 'border-[#13AAFF]/85 shadow-[0_0_28px_rgba(19,170,255,0.2)]'
                        : ''
                    }`}
                  >
                    <div className="mb-4 flex justify-center rounded-xl border border-[#153E63]/60 bg-[#040D1B]/85 py-2.5">
                      {stage.renderVisual()}
                    </div>

                    <h3 className="font-display text-sm font-bold tracking-wide text-[#EEF6FF]">
                      <span className="text-[#F4B860]">{stage.step}</span> {stage.title}
                    </h3>

                    <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-[#91A9C1]">
                      {stage.bullets.map((bullet) => (
                        <li key={bullet} className="flex items-start gap-2">
                          <span
                            className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#13AAFF]"
                            aria-hidden="true"
                          />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        <div
          aria-live="polite"
          className="sg-glass-panel mt-5 flex flex-col justify-between gap-3 rounded-2xl px-5 py-3.5 sm:flex-row sm:items-center"
        >
          <div>
            <span className="font-display text-xs font-semibold uppercase tracking-wider text-[#13AAFF]">
              Stage {activeStage.step} · {activeStage.title}
            </span>
            <p className="mt-1 text-xs leading-relaxed text-[#EEF6FF]/90">
              {activeStage.explanation}
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-[#153E63] bg-[#061326] px-3 py-1 text-[11px] text-[#91A9C1]">
            Supported Datasets &amp; Public Sources
          </span>
        </div>
      </div>
    </section>
  );
}
