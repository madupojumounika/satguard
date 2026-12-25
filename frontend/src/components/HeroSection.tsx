import type { MutableRefObject } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, PlayCircle, Rocket } from 'lucide-react';
import type { ScrollStoryState } from '../hooks/useScrollProgress';
import { EarthScene } from './EarthScene';

interface HeroSectionProps {
  storyStateRef: MutableRefObject<ScrollStoryState>;
}

export function HeroSection({ storyStateRef }: HeroSectionProps) {
  const scrollToFeatures = () => {
    const el = document.getElementById('features');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section
      id="home"
      className="relative flex min-h-[calc(100vh-68px)] flex-col justify-between overflow-hidden px-4 pb-8 pt-10 sm:px-6 sm:pt-16 lg:px-8"
    >
      <EarthScene storyStateRef={storyStateRef} />

      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 items-center">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#153E63] bg-[#07182B]/80 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#13AAFF] shadow-[0_0_20px_rgba(19,170,255,0.16)] backdrop-blur-md">
            <Rocket className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
            <span>AI-POWERED SPACE INTELLIGENCE</span>
          </div>

          <h1 className="mt-5 font-display text-5xl font-bold tracking-tight text-[#EEF6FF] sm:text-6xl lg:text-7xl">
            SatGuard <span className="text-[#13AAFF]">AI</span>
          </h1>

          <p className="mt-4 font-display text-xl font-semibold leading-snug text-[#EEF6FF]/95 sm:text-2xl lg:text-[28px]">
            The Spacecraft Digital Twin for a Safer and Smarter Space.
          </p>

          <p className="mt-4 max-w-xl text-base leading-relaxed text-[#91A9C1] sm:text-lg">
            Monitor, analyze and investigate spacecraft systems through 3D visualization, orbital
            intelligence, telemetry analysis and AI-powered anomaly detection.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              to="/mission-control"
              className="sg-primary-btn inline-flex items-center gap-2.5 rounded-full px-6 py-3.5 text-sm font-semibold text-[#EEF6FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF] sm:text-base"
            >
              <Rocket className="h-4 w-4" aria-hidden="true" />
              <span>Explore Mission Control</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={scrollToFeatures}
              className="sg-secondary-btn inline-flex items-center gap-2.5 rounded-full px-6 py-3.5 text-sm font-semibold text-[#EEF6FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF] sm:text-base"
            >
              <PlayCircle className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
              <span>Discover the Platform</span>
            </button>
          </div>
        </div>
      </div>

      <div className="relative z-10 mx-auto mt-8 flex flex-col items-center">
        <button
          type="button"
          onClick={scrollToFeatures}
          className="group flex flex-col items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[#91A9C1] transition-colors hover:text-[#EEF6FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF]"
          aria-label="Scroll to Platform Capabilities"
        >
          <span className="text-[10px] uppercase tracking-wider">Scroll to Explore</span>
          <span className="flex h-7 w-5 items-start justify-center rounded-full border border-[#153E63] bg-[#07182B]/70 p-1 group-hover:border-[#13AAFF]">
            <ChevronDown className="h-3 w-3 animate-bounce text-[#13AAFF]" aria-hidden="true" />
          </span>
        </button>
      </div>
    </section>
  );
}
