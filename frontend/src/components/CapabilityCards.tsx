import type { ComponentType } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Brain,
  Globe,
  Satellite,
  ShieldCheck,
  Zap,
} from 'lucide-react';

interface CapabilityItem {
  title: string;
  description: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
  tileClass: string;
  iconClass: string;
}

const CAPABILITIES: CapabilityItem[] = [
  {
    title: '3D Earth Visualization',
    description: 'Explore our planet in stunning detail',
    to: '/mission-control',
    icon: Globe,
    tileClass:
      'border-[#13AAFF]/35 bg-[radial-gradient(circle_at_50%_0%,rgba(19,170,255,0.28)_0%,rgba(7,85,219,0.08)_75%)]',
    iconClass: 'text-[#13AAFF]',
  },
  {
    title: 'Satellite Explorer',
    description: 'Track and monitor satellites in real-time',
    to: '/explore',
    icon: Satellite,
    tileClass:
      'border-[#13AAFF]/35 bg-[radial-gradient(circle_at_50%_0%,rgba(19,170,255,0.26)_0%,rgba(7,85,219,0.08)_75%)]',
    iconClass: 'text-[#4CC3FF]',
  },
  {
    title: 'AI Anomaly Detection',
    description: 'Identify and predict potential issues',
    to: '/anomaly-detection',
    icon: Brain,
    tileClass:
      'border-[#13AAFF]/35 bg-[radial-gradient(circle_at_50%_0%,rgba(19,170,255,0.26)_0%,rgba(7,85,219,0.08)_75%)]',
    iconClass: 'text-[#13AAFF]',
  },
  {
    title: 'Predictive Analytics',
    description: 'Forecast risks and ensure mission continuity',
    to: '/digital-twin',
    icon: BarChart3,
    tileClass:
      'border-[#38BDF8]/35 bg-[radial-gradient(circle_at_50%_0%,rgba(56,189,248,0.26)_0%,rgba(7,85,219,0.08)_75%)]',
    iconClass: 'text-[#38BDF8]',
  },
  {
    title: 'Mission Protection',
    description: 'Advanced insights for uninterrupted operations',
    to: '/mission-control',
    icon: ShieldCheck,
    tileClass:
      'border-emerald-400/35 bg-[radial-gradient(circle_at_50%_0%,rgba(52,211,153,0.24)_0%,rgba(6,78,59,0.12)_75%)]',
    iconClass: 'text-emerald-400',
  },
  {
    title: 'Real-Time Alerts',
    description: 'Stay informed with instant notifications',
    to: '/anomaly-detection',
    icon: Zap,
    tileClass:
      'border-amber-400/35 bg-[radial-gradient(circle_at_50%_0%,rgba(251,191,36,0.24)_0%,rgba(120,53,15,0.12)_75%)]',
    iconClass: 'text-amber-400',
  },
];

export function CapabilityCards() {
  return (
    <section id="features" className="relative z-10 px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <div className="mx-auto max-w-7xl">
        <div className="sg-glass-panel rounded-3xl px-5 py-7 sm:px-7 sm:py-9">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#EEF6FF] sm:text-3xl">
              Powerful Capabilities
            </h2>
            <p className="mt-1.5 text-xs text-[#91A9C1] sm:text-sm">
              Comprehensive tools for complete space mission intelligence
            </p>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <Link
                  key={cap.title}
                  to={cap.to}
                  className="sg-glass-card group flex flex-col items-center rounded-2xl px-4 py-6 text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF]"
                >
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-xl border shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] transition-transform duration-300 group-hover:scale-105 ${cap.tileClass}`}
                  >
                    <Icon className={`h-6 w-6 ${cap.iconClass}`} aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-display text-sm font-semibold leading-snug text-[#EEF6FF] transition-colors group-hover:text-[#13AAFF]">
                    {cap.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#91A9C1]">
                    {cap.description}
                  </p>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
