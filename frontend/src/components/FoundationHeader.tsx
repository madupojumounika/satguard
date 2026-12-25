import { Orbit } from 'lucide-react';

export function FoundationHeader() {
  return (
    <header className="border-b border-[#153E63]/70 bg-[#020713]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#153E63] bg-[#07182B] text-[#13AAFF]">
            <Orbit className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <span className="font-display text-lg font-bold tracking-tight text-[#EEF6FF]">
              SatGuard <span className="text-[#13AAFF]">AI</span>
            </span>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#91A9C1]">
              Monitor · Predict · Protect
            </p>
          </div>
        </div>

        <span className="rounded-full border border-[#153E63] bg-[#07182B] px-3 py-1 text-xs font-medium text-[#13AAFF]">
          Foundation Ready
        </span>
      </div>
    </header>
  );
}
