import type { ReactNode } from 'react';
import { FoundationHeader } from '../components/FoundationHeader';

export function MainLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#020713] text-[#EEF6FF]">
      <FoundationHeader />
      <main className="flex-1">{children}</main>
    </div>
  );
}
