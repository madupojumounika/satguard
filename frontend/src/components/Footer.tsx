import type { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Github, Linkedin, Youtube } from 'lucide-react';
import { SatGuardLogo } from './SatGuardLogo';

const PLATFORM_LINKS = [
  { label: 'Mission Control', to: '/mission-control' },
  { label: 'Satellite Explorer', to: '/explore' },
  { label: 'Spacecraft Digital Twin', to: '/digital-twin' },
  { label: 'Telemetry Intelligence', to: '/telemetry-intelligence' },
  { label: 'Anomaly Detection', to: '/anomaly-detection' },
];

const NAVIGATION_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'Capabilities', href: '#features' },
  { label: 'How It Works', href: '#workflow' },
  { label: 'Mission Insights', href: '#insights' },
  { label: 'Research', href: '#research' },
];

const RESOURCE_LINKS = [
  { label: 'Documentation', to: '/docs' },
  { label: 'Contact', to: '/contact' },
  { label: 'Privacy Policy', to: '/legal/privacy' },
  { label: 'Terms of Use', to: '/legal/terms' },
];

const SOCIAL_LINKS = [
  { label: 'LinkedIn', href: 'https://www.linkedin.com', icon: 'linkedin' as const },
  { label: 'GitHub', href: 'https://github.com', icon: 'github' as const },
  { label: 'YouTube', href: 'https://www.youtube.com', icon: 'youtube' as const },
  { label: 'X', href: 'https://x.com', icon: 'x' as const },
];

function XIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export function Footer() {
  const currentYear = new Date().getFullYear();

  const handleAnchor = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!href.startsWith('#')) return;
    e.preventDefault();
    const target = document.getElementById(href.slice(1));
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <footer
      id="contact"
      className="relative z-10 border-t border-[#153E63]/80 bg-[#020713]"
    >
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <SatGuardLogo />
            <p className="mt-4 max-w-sm text-xs leading-relaxed text-[#91A9C1]">
              An AI-powered 3D spacecraft digital twin for satellite health monitoring, orbital
              visualization, and predictive fault intelligence.
            </p>

            <div className="mt-5 flex items-center gap-2.5">
              {SOCIAL_LINKS.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${item.label} (opens in a new tab)`}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#153E63]/80 bg-[#07182B]/80 text-[#91A9C1] transition-colors hover:border-[#13AAFF] hover:text-[#13AAFF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF]"
                >
                  {item.icon === 'linkedin' && <Linkedin className="h-4 w-4" />}
                  {item.icon === 'github' && <Github className="h-4 w-4" />}
                  {item.icon === 'youtube' && <Youtube className="h-4 w-4" />}
                  {item.icon === 'x' && <XIcon />}
                </a>
              ))}
            </div>
          </div>

          <div className="lg:col-span-3">
            <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[#EEF6FF]">
              Platform
            </h3>
            <ul className="mt-4 space-y-2.5">
              {PLATFORM_LINKS.map((item) => (
                <li key={item.label}>
                  <Link
                    to={item.to}
                    className="text-xs text-[#91A9C1] transition-colors hover:text-[#13AAFF]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[#EEF6FF]">
              Explore
            </h3>
            <ul className="mt-4 space-y-2.5">
              {NAVIGATION_LINKS.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    onClick={(e) => handleAnchor(e, item.href)}
                    className="text-xs text-[#91A9C1] transition-colors hover:text-[#13AAFF]"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[#EEF6FF]">
              Resources
            </h3>
            <ul className="mt-4 space-y-2.5">
              {RESOURCE_LINKS.map((item) => (
                <li key={item.label}>
                  <Link
                    to={item.to}
                    className="text-xs text-[#91A9C1] transition-colors hover:text-[#13AAFF]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>

            <div className="mt-5 flex flex-wrap items-center gap-3 text-[11px] text-[#91A9C1]">
              <a
                href="https://celestrak.org/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-[#13AAFF]"
              >
                <span>CelesTrak</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <span className="text-[#153E63]">·</span>
              <a
                href="https://opssat1.esoc.esa.int/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-[#13AAFF]"
              >
                <span>ESA OPS-SAT</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <span className="text-[#153E63]">·</span>
              <a
                href="https://visibleearth.nasa.gov/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-[#13AAFF]"
              >
                <span>NASA Imagery</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col justify-between gap-3 border-t border-[#153E63]/60 pt-6 text-[11px] text-[#91A9C1] sm:flex-row sm:items-center">
          <p>© {currentYear} SatGuard AI. All rights reserved.</p>
          <p>
            Research prototype · Decision-support outputs only · No formal affiliation with NASA,
            ESA, or ISRO.
          </p>
        </div>
      </div>
    </footer>
  );
}
