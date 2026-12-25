import { Link } from 'react-router-dom';
import { ArrowLeft, Construction } from 'lucide-react';
import { SatGuardLogo } from '../components/SatGuardLogo';

interface PlaceholderRoutePageProps {
  title: string;
  routePath: string;
  description: string;
}

export function PlaceholderRoutePage({
  title,
  routePath,
  description,
}: PlaceholderRoutePageProps) {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#020713] px-4 py-8 text-[#EEF6FF] sm:px-6 lg:px-8">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link
          to="/"
          className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF]"
        >
          <SatGuardLogo />
        </Link>

        <Link
          to="/"
          className="sg-secondary-btn inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-[#EEF6FF]"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
          <span>Back to Landing Page</span>
        </Link>
      </header>

      <main className="mx-auto my-12 w-full max-w-2xl">
        <div className="sg-glass-panel rounded-3xl p-8 text-center sm:p-10">
          <div className="sg-icon-tile mx-auto flex h-14 w-14 items-center justify-center rounded-2xl text-[#13AAFF]">
            <Construction className="h-7 w-7" aria-hidden="true" />
          </div>

          <span className="mt-5 inline-block rounded-full border border-[#153E63] bg-[#061326] px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-[#13AAFF]">
            Temporary Route · {routePath}
          </span>

          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-[#EEF6FF]">
            {title}
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-[#91A9C1] sm:text-base">
            {description}
          </p>

          <div className="mt-8 flex justify-center">
            <Link
              to="/"
              className="sg-primary-btn inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-[#EEF6FF]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Return to SatGuard AI Home</span>
            </Link>
          </div>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-5xl text-center text-xs text-[#91A9C1]">
        SatGuard AI Research Prototype · Page 01 (Landing Page) active; other routes are temporary placeholders.
      </footer>
    </div>
  );
}
