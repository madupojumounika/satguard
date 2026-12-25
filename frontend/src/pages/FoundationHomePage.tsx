import { CheckCircle2, Layers } from 'lucide-react';
import { useAppContext } from '../context/AppContext';

const STACK_CHECKS = [
  'React + TypeScript + Vite configured',
  'Tailwind CSS design tokens initialized',
  'Three.js, React Three Fiber, Drei & CesiumJS installed',
  'GSAP + ScrollTrigger, Recharts & Lucide React installed',
  'React Router & 12-module frontend architecture ready',
];

export function FoundationHomePage() {
  const { webglSupported, reducedMotion } = useAppContext();

  return (
    <section className="mx-auto max-w-4xl px-6 py-16 sm:py-24">
      <div className="rounded-3xl border border-[#153E63] bg-[#07182B]/75 p-8 shadow-2xl backdrop-blur-md sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#153E63] bg-[#061326] px-3 py-1 text-xs font-semibold uppercase tracking-widest text-[#13AAFF]">
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Project Foundation</span>
        </div>

        <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-[#EEF6FF] sm:text-4xl">
          SatGuard <span className="text-[#13AAFF]">AI</span>
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#91A9C1] sm:text-base">
          An AI-Powered 3D Spacecraft Digital Twin for Satellite Health Monitoring, Orbital
          Visualization and Predictive Fault Intelligence.
        </p>

        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {STACK_CHECKS.map((item) => (
            <div
              key={item}
              className="flex items-center gap-2.5 rounded-xl border border-[#153E63]/70 bg-[#061326]/80 px-4 py-3 text-xs text-[#EEF6FF]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#13AAFF]" aria-hidden="true" />
              <span>{item}</span>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap gap-3 border-t border-[#153E63]/60 pt-5 text-xs text-[#91A9C1]">
          <span>
            WebGL Status:{' '}
            <strong className="text-[#EEF6FF]">
              {webglSupported ? 'Available' : 'Unavailable'}
            </strong>
          </span>
          <span>·</span>
          <span>
            Reduced Motion:{' '}
            <strong className="text-[#EEF6FF]">
              {reducedMotion ? 'Enabled' : 'Standard'}
            </strong>
          </span>
          <span>·</span>
          <span>Awaiting Page 01 implementation instructions</span>
        </div>
      </div>
    </section>
  );
}
