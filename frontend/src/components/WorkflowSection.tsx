import { useEffect, useRef } from 'react';
import type { ComponentType } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Activity,
  AlertTriangle,
  Eye,
  FileText,
  Radar,
  Search,
  Stethoscope,
} from 'lucide-react';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';

gsap.registerPlugin(ScrollTrigger);

interface WorkflowStep {
  number: string;
  title: string;
  detail: string;
  icon: ComponentType<{ className?: string }>;
}

const WORKFLOW_STEPS: WorkflowStep[] = [
  { number: '01', title: 'Observe', detail: 'Ingest spacecraft & orbital context', icon: Eye },
  { number: '02', title: 'Track', detail: 'Follow trajectory & attitude state', icon: Radar },
  { number: '03', title: 'Monitor', detail: 'Inspect subsystem telemetry trends', icon: Activity },
  { number: '04', title: 'Detect', detail: 'Flag anomalous signal deviations', icon: AlertTriangle },
  { number: '05', title: 'Diagnose', detail: 'Isolate subsystem fault hypotheses', icon: Stethoscope },
  { number: '06', title: 'Investigate', detail: 'Correlate on the 3D digital twin', icon: Search },
  { number: '07', title: 'Report', detail: 'Document findings for engineering review', icon: FileText },
];

export function WorkflowSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || reducedMotion) return;

    const ctx = gsap.context(() => {
      const cards = gsap.utils.toArray<HTMLElement>('.sg-workflow-step');
      gsap.fromTo(
        cards,
        { opacity: 0.25, y: 18 },
        {
          opacity: 1,
          y: 0,
          duration: 0.55,
          stagger: 0.08,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 75%',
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
      id="workflow"
      ref={sectionRef}
      className="relative z-10 px-4 py-16 sm:px-6 lg:px-8 lg:py-24"
    >
      <div className="mx-auto max-w-7xl">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full border border-[#153E63] bg-[#07182B]/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#13AAFF]">
            Engineering Workflow
          </span>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#EEF6FF] sm:text-4xl">
            From Telemetry Observation to Engineering Action
          </h2>
          <p className="mt-2.5 text-sm text-[#91A9C1] sm:text-base">
            A structured seven-stage loop designed for spacecraft systems analysis.
          </p>
        </div>

        <div className="relative mt-12">
          <div
            className="pointer-events-none absolute left-8 right-8 top-11 hidden h-[2px] bg-gradient-to-r from-[#0755DB]/30 via-[#13AAFF]/70 to-[#0755DB]/30 xl:block"
            aria-hidden="true"
          />

          <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7">
            {WORKFLOW_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.number}
                  className="sg-workflow-step sg-glass-card relative flex flex-col items-center rounded-2xl p-5 text-center"
                >
                  <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full border border-[#13AAFF]/45 bg-[#061326] text-[#13AAFF] shadow-[0_0_20px_rgba(19,170,255,0.22)]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>

                  <span className="mt-3 font-display text-xs font-bold tracking-[0.2em] text-[#13AAFF]">
                    {step.number}
                  </span>
                  <h3 className="mt-1 font-display text-base font-bold text-[#EEF6FF]">
                    {step.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#91A9C1]">
                    {step.detail}
                  </p>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
