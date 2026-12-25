import { useEffect, useState } from 'react';
import type { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Menu, X } from 'lucide-react';
import { SatGuardLogo } from './SatGuardLogo';

interface NavItem {
  id: string;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home' },
  { id: 'features', label: 'Features' },
  { id: 'digital-twin', label: 'Explore' },
  { id: 'research', label: 'Research' },
  { id: 'workflow', label: 'About' },
  { id: 'contact', label: 'Contact' },
];

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [activeId, setActiveId] = useState('home');
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
      const scrollPos = window.scrollY + 160;
      let current = 'home';
      for (const item of NAV_ITEMS) {
        const el = document.getElementById(item.id);
        if (el && el.offsetTop <= scrollPos) {
          current = item.id;
        }
      }
      setActiveId(current);
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleAnchorClick = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    setMobileOpen(false);
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveId(id);
    }
  };

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-all duration-300 ${
        scrolled
          ? 'border-b border-[#153E63]/80 bg-[#020713]/90 shadow-[0_8px_32px_rgba(2,7,19,0.75)] backdrop-blur-xl'
          : 'border-b border-[#153E63]/30 bg-[#020713]/45 backdrop-blur-md'
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <a
          href="#home"
          onClick={(e) => handleAnchorClick(e, 'home')}
          className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF]"
          aria-label="SatGuard AI Home"
        >
          <SatGuardLogo />
        </a>

        <nav aria-label="Primary Navigation" className="hidden items-center gap-1 lg:flex">
          {NAV_ITEMS.map((item) => {
            const isActive = activeId === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => handleAnchorClick(e, item.id)}
                className={`relative rounded-lg px-3.5 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF] ${
                  isActive ? 'text-[#EEF6FF]' : 'text-[#91A9C1] hover:text-[#EEF6FF]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    className="absolute inset-x-3 -bottom-[1px] h-[2px] rounded-full bg-gradient-to-r from-[#0755DB] via-[#13AAFF] to-[#0755DB] shadow-[0_0_10px_#13AAFF]"
                    aria-hidden="true"
                  />
                )}
              </a>
            );
          })}
        </nav>

        <div className="hidden items-center gap-4 lg:flex">
          <div
            className="flex items-center gap-2 rounded-full border border-[#153E63]/80 bg-[#07182B]/70 px-3 py-1.5 text-xs font-medium text-[#EEF6FF]"
            title="Prototype UI status indicator"
          >
            <span className="sg-status-dot h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            <span>System Online</span>
          </div>

          <Link
            to="/auth"
            className="sg-primary-btn inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold text-[#EEF6FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF]"
          >
            <span>Get Started</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex items-center justify-center rounded-lg border border-[#153E63] bg-[#07182B]/80 p-2 text-[#EEF6FF] transition-colors hover:border-[#13AAFF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF] lg:hidden"
          aria-expanded={mobileOpen}
          aria-controls="mobile-navigation"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div
          id="mobile-navigation"
          className="border-t border-[#153E63]/80 bg-[#020713]/95 px-4 pb-6 pt-4 backdrop-blur-xl lg:hidden"
        >
          <nav className="flex flex-col gap-1" aria-label="Mobile Navigation">
            {NAV_ITEMS.map((item) => {
              const isActive = activeId === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => handleAnchorClick(e, item.id)}
                  className={`rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#07182B] text-[#13AAFF]'
                      : 'text-[#91A9C1] hover:bg-[#07182B]/60 hover:text-[#EEF6FF]'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="mt-4 flex flex-col gap-3 border-t border-[#153E63]/60 pt-4">
            <div className="flex items-center gap-2 text-xs text-[#91A9C1]">
              <span className="sg-status-dot h-2 w-2 rounded-full bg-emerald-400" />
              <span>System Online · Prototype Environment</span>
            </div>
            <Link
              to="/auth"
              onClick={() => setMobileOpen(false)}
              className="sg-primary-btn inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-[#EEF6FF]"
            >
              <span>Get Started</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
