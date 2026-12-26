import { type ReactNode, useState } from 'react';
import { MissionSidebar } from '../components/dashboard/MissionSidebar';
import { MissionTopbar } from '../components/dashboard/MissionTopbar';
import type { MissionAlert, PropagatedSatellite } from '../types/mission';

interface DashboardLayoutProps {
  children: ReactNode;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  satellites?: PropagatedSatellite[];
  onSelectSatellite?: (noradId: number) => void;
  connectionStatus: 'connected' | 'loading' | 'error';
  lastUpdated?: string | null;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  alerts?: MissionAlert[];
}

export function DashboardLayout({
  children,
  searchQuery,
  onSearchChange,
  satellites = [],
  onSelectSatellite,
  connectionStatus,
  lastUpdated,
  onRefresh,
  isRefreshing = false,
  alerts = [],
}: DashboardLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-[#020713] text-[#EEF6FF]">
      <MissionSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        alertCount={alerts.length}
      />

      <div className="relative flex min-w-0 flex-1 flex-col">
        <div
          className="pointer-events-none fixed inset-0 z-0 opacity-45"
          style={{
            backgroundImage:
              'radial-gradient(circle at 58% 22%, rgba(19, 170, 255, 0.12) 0%, transparent 52%), radial-gradient(circle at 18% 72%, rgba(7, 85, 219, 0.08) 0%, transparent 48%)',
          }}
          aria-hidden="true"
        />

        <MissionTopbar
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          satellites={satellites}
          onSelectSatellite={onSelectSatellite}
          connectionStatus={connectionStatus}
          lastUpdated={lastUpdated}
          onRefresh={onRefresh}
          isRefreshing={isRefreshing}
          alerts={alerts}
        />

        <main className="relative z-10 flex-1 px-4 py-5 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
