import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Construction } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';

interface DashboardModulePlaceholderPageProps {
  title: string;
  routePath: string;
  description: string;
}

export function DashboardModulePlaceholderPage({
  title,
  routePath,
  description,
}: DashboardModulePlaceholderPageProps) {
  const [searchQuery, setSearchQuery] = useState('');

  return (
    <DashboardLayout
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      connectionStatus="connected"
      lastUpdated={new Date().toISOString()}
    >
      <div className="mx-auto my-8 max-w-2xl">
        <div className="sg-glass-panel rounded-3xl p-8 text-center sm:p-10">
          <div className="sg-icon-tile mx-auto flex h-14 w-14 items-center justify-center rounded-2xl text-[#13AAFF]">
            <Construction className="h-7 w-7" aria-hidden="true" />
          </div>

          <span className="mt-5 inline-block rounded-full border border-[#153E63] bg-[#061326] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-widest text-[#13AAFF]">
            Authenticated Module Route · {routePath}
          </span>

          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-[#EEF6FF] sm:text-3xl">
            {title}
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-[#91A9C1]">{description}</p>

          <div className="mt-8 flex justify-center">
            <Link
              to="/mission-control"
              className="sg-primary-btn inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold text-[#EEF6FF]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Return to Mission Control</span>
            </Link>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
