import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export function DigitalTwinShortcutPanel() {
  return (
    <section
      aria-label="Spacecraft Digital Twin Shortcut"
      className="sg-glass-panel relative flex flex-col justify-between overflow-hidden rounded-2xl p-4 sm:p-5"
    >
      <div
        className="pointer-events-none absolute -bottom-10 -right-10 h-44 w-56 rounded-full bg-[#13AAFF]/18 blur-2xl"
        aria-hidden="true"
      />

      <div className="relative z-10 flex items-center justify-between gap-4">
        <div className="max-w-[62%] space-y-3">
          <span className="inline-block rounded-full border border-[#153E63] bg-[#061326] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#7AD6FF]">
            Interactive 3D Bus
          </span>
          <h2 className="font-display text-base font-bold leading-snug text-[#EEF6FF] sm:text-lg">
            Explore the
            <span className="block text-[#7AD6FF]">Spacecraft Digital Twin</span>
          </h2>
          <p className="text-[11px] text-[#91A9C1]">
            Inspect solar arrays, thermal control, avionics &amp; attitude subsystems.
          </p>
          <Link
            to="/digital-twin"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#13AAFF]/55 bg-[#061326] px-4 py-2 text-xs font-semibold text-[#EEF6FF] shadow-[0_0_20px_rgba(19,170,255,0.2)] transition hover:border-[#13AAFF] hover:bg-[#0755DB]"
          >
            <span>Open 3D View</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
          </Link>
        </div>

        <div className="relative h-32 w-32 shrink-0 sm:h-36 sm:w-36" aria-hidden="true">
          <svg viewBox="0 0 160 160" className="h-full w-full">
            <defs>
              <radialGradient id="sgTwinEarthLimb" cx="72%" cy="82%" r="65%">
                <stop offset="0%" stopColor="#13AAFF" stopOpacity="0.45" />
                <stop offset="55%" stopColor="#0755DB" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#020713" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="sgSolarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#0B3B78" />
                <stop offset="50%" stopColor="#13AAFF" stopOpacity="0.7" />
                <stop offset="100%" stopColor="#06234D" />
              </linearGradient>
              <linearGradient id="sgBusGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#CBD5E1" />
                <stop offset="55%" stopColor="#64748B" />
                <stop offset="100%" stopColor="#1E293B" />
              </linearGradient>
            </defs>

            <circle cx="116" cy="128" r="64" fill="url(#sgTwinEarthLimb)" />
            <path
              d="M 48 152 Q 108 100 158 122"
              fill="none"
              stroke="#38BDF8"
              strokeOpacity="0.55"
              strokeWidth="2"
            />

            <g transform="translate(80 68) rotate(-26)">
              <rect
                x="-62"
                y="-11"
                width="44"
                height="22"
                rx="2"
                fill="url(#sgSolarGrad)"
                stroke="#7AD6FF"
                strokeWidth="1"
              />
              <line x1="-47" y1="-11" x2="-47" y2="11" stroke="#020713" strokeOpacity="0.45" />
              <line x1="-32" y1="-11" x2="-32" y2="11" stroke="#020713" strokeOpacity="0.45" />

              <rect
                x="18"
                y="-11"
                width="44"
                height="22"
                rx="2"
                fill="url(#sgSolarGrad)"
                stroke="#7AD6FF"
                strokeWidth="1"
              />
              <line x1="33" y1="-11" x2="33" y2="11" stroke="#020713" strokeOpacity="0.45" />
              <line x1="48" y1="-11" x2="48" y2="11" stroke="#020713" strokeOpacity="0.45" />

              <rect x="-18" y="-3" width="36" height="6" fill="#94A3B8" />
              <rect
                x="-14"
                y="-14"
                width="28"
                height="28"
                rx="4"
                fill="url(#sgBusGrad)"
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <circle cx="0" cy="-2" r="5" fill="#0F172A" stroke="#13AAFF" strokeWidth="1.2" />
              <path
                d="M -7 -19 Q 0 -27 7 -19"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="1.6"
              />
              <line x1="0" y1="-14" x2="0" y2="-22" stroke="#13AAFF" strokeWidth="1.5" />
              <circle cx="0" cy="-23" r="2" fill="#38BDF8" />
            </g>
          </svg>
        </div>
      </div>
    </section>
  );
}
