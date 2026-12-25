interface SatGuardLogoProps {
  showTagline?: boolean;
  size?: 'sm' | 'md';
}

export function SatGuardLogo({ showTagline = true, size = 'md' }: SatGuardLogoProps) {
  const iconSize = size === 'sm' ? 'h-8 w-8' : 'h-9 w-9';

  return (
    <div className="flex items-center gap-3">
      <div className={`relative flex shrink-0 items-center justify-center ${iconSize}`}>
        <svg
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-full w-full drop-shadow-[0_0_10px_rgba(19,170,255,0.45)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="sgPlanetGrad" x1="8" y1="8" x2="32" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#13AAFF" />
              <stop offset="100%" stopColor="#0755DB" />
            </linearGradient>
          </defs>
          <circle cx="20" cy="20" r="9.5" fill="url(#sgPlanetGrad)" fillOpacity="0.92" />
          <circle cx="20" cy="20" r="9.5" stroke="#85D6FF" strokeOpacity="0.55" strokeWidth="1" />
          <ellipse
            cx="20"
            cy="20"
            rx="17"
            ry="6.4"
            transform="rotate(-28 20 20)"
            stroke="#13AAFF"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="33.5" cy="12.5" r="2.4" fill="#EEF6FF" />
          <circle cx="33.5" cy="12.5" r="4.4" fill="#13AAFF" fillOpacity="0.28" />
        </svg>
      </div>

      <div className="flex flex-col leading-none">
        <span className="font-display text-lg font-bold tracking-tight text-[#EEF6FF] sm:text-xl">
          SatGuard <span className="text-[#13AAFF]">AI</span>
        </span>
        {showTagline && (
          <span className="mt-1 text-[9px] font-medium uppercase tracking-[0.22em] text-[#91A9C1]">
            MONITOR · PREDICT · PROTECT
          </span>
        )}
      </div>
    </div>
  );
}
