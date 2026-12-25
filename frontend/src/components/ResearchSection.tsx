import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Activity,
  BrainCircuit,
  Database,
  ExternalLink,
  Search,
  ShieldCheck,
  Target,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
} from 'recharts';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';

gsap.registerPlugin(ScrollTrigger);

const RESEARCH_FOCUS_ITEMS = [
  { text: 'Satellite telemetry anomaly detection.', icon: Activity },
  { text: 'AI-assisted fault diagnosis.', icon: BrainCircuit },
  { text: 'Spacecraft health assessment.', icon: ShieldCheck },
  { text: 'Explainable AI for engineering investigations.', icon: Search },
];

interface DataSourceRef {
  shortName: string;
  usage: string;
  url: string;
}

const DATA_FOUNDATIONS: DataSourceRef[] = [
  {
    shortName: 'ESA',
    usage: 'Spacecraft telemetry datasets (e.g., ESOC benchmarks)',
    url: 'https://kelvins.esa.int/',
  },
  {
    shortName: 'OPS-SAT',
    usage: 'On-board telemetry for research and analysis',
    url: 'https://opssat1.esoc.esa.int/',
  },
  {
    shortName: 'CelesTrak',
    usage: 'Orbital elements (TLE / GP) for tracking & propagation',
    url: 'https://celestrak.org/',
  },
  {
    shortName: 'NASA',
    usage: 'Earth observation imagery (Blue Marble / Visible Earth)',
    url: 'https://visibleearth.nasa.gov/',
  },
];

const AI_PIPELINE_STEPS = [
  'Data Ingestion',
  'Pre-processing',
  'Feature Engineering',
  'Anomaly Detection',
  'Explainability',
  'Health Assessment',
];

const WAVE_DATA = [
  { x: 1, v: 18 },
  { x: 2, v: 32 },
  { x: 3, v: 26 },
  { x: 4, v: 58 },
  { x: 5, v: 44 },
  { x: 6, v: 74 },
  { x: 7, v: 38 },
  { x: 8, v: 24 },
];

export function ResearchSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || reducedMotion) return;

    const ctx = gsap.context(() => {
      const blocks = gsap.utils.toArray<HTMLElement>('.sg-research-block');
      gsap.fromTo(
        blocks,
        { opacity: 0.28, y: 18 },
        {
          opacity: 1,
          y: 0,
          duration: 0.55,
          stagger: 0.1,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 78%',
            end: 'top 35%',
            toggleActions: 'play none none reverse',
          },
        }
      );
    }, el);

    return () => {
      ctx.revert();
    };
  }, [reducedMotion]);

  return (
    <section
      id="research"
      ref={sectionRef}
      className="relative z-10 px-4 py-16 sm:px-6 lg:px-8 lg:py-24"
    >
      <div className="mx-auto max-w-7xl">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="sg-research-block flex flex-col justify-center lg:col-span-3">
            <span className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-[#13AAFF]">
              06 / Research &amp; Innovation
            </span>
            <h2 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight text-[#EEF6FF]">
              Built on Data.{' '}
              <span className="text-[#F4B860]">Driven by Intelligence.</span>
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#91A9C1]">
              Exploring AI-powered approaches to spacecraft telemetry analysis, anomaly detection
              and predictive health monitoring.
            </p>
          </div>

          <div className="sg-research-block sg-glass-panel rounded-2xl p-5 lg:col-span-3">
            <div className="flex items-center gap-2 border-b border-[#153E63]/60 pb-3">
              <Target className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
              <h3 className="font-display text-sm font-bold text-[#EEF6FF]">Research Focus</h3>
            </div>

            <ul className="mt-4 space-y-3.5">
              {RESEARCH_FOCUS_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.text} className="flex items-start gap-3 text-xs text-[#EEF6FF]/90">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#153E63] bg-[#061326] text-[#13AAFF]">
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="leading-relaxed">{item.text}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          <div
            id="research-sources"
            className="sg-research-block sg-glass-panel rounded-2xl p-5 lg:col-span-3"
          >
            <div className="flex items-center gap-2 border-b border-[#153E63]/60 pb-3">
              <Database className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
              <h3 className="font-display text-sm font-bold text-[#EEF6FF]">Data Foundations</h3>
            </div>

            <ul className="mt-3 divide-y divide-[#153E63]/50">
              {DATA_FOUNDATIONS.map((src) => (
                <li key={src.shortName} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-xs font-bold text-[#EEF6FF]">
                        {src.shortName}
                      </span>
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
                        Public
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#91A9C1]">{src.usage}</p>
                  </div>

                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${src.shortName} external source`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#153E63] bg-[#061326] text-[#91A9C1] transition-colors hover:border-[#13AAFF] hover:text-[#13AAFF]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div
            id="research-pipeline"
            className="sg-research-block sg-glass-panel flex flex-col justify-between rounded-2xl p-5 lg:col-span-3"
          >
            <div>
              <div className="flex items-center gap-2 border-b border-[#153E63]/60 pb-3">
                <BrainCircuit className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
                <h3 className="font-display text-sm font-bold text-[#EEF6FF]">
                  AI Intelligence Pipeline
                </h3>
              </div>

              <ol className="mt-3.5 grid grid-cols-2 gap-2">
                {AI_PIPELINE_STEPS.map((step, idx) => (
                  <li
                    key={step}
                    className="rounded-lg border border-[#153E63]/80 bg-[#061326]/85 px-2.5 py-2 text-[11px]"
                  >
                    <span className="block text-[9px] font-bold text-[#13AAFF]">0{idx + 1}</span>
                    <span className="font-medium text-[#EEF6FF]">{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="mt-4 h-20 w-full overflow-hidden rounded-xl border border-[#153E63]/60 bg-[#030B1A]/90 px-1 pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={WAVE_DATA}>
                  <defs>
                    <linearGradient id="sgResearchWave" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#13AAFF" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="#13AAFF" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Area
                    type="monotone"
                    dataKey="v"
                    stroke="#13AAFF"
                    strokeWidth={1.8}
                    fill="url(#sgResearchWave)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
