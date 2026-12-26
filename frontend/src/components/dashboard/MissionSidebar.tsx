import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  Box,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileBarChart2,
  FlaskConical,
  Globe,
  HeartPulse,
  Home,
  LogOut,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import { SatGuardLogo } from '../SatGuardLogo';
import { useAuth } from '../../context/AuthContext';

export interface SidebarNavItem {
  label: string;
  to: string;
  icon: typeof Home;
  badge?: number;
}

interface MissionSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  alertCount: number;
}

export function MissionSidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  alertCount,
}: MissionSidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const navItems: SidebarNavItem[] = [
    { label: 'Mission Control', to: '/mission-control', icon: Home },
    { label: 'Orbital Intelligence', to: '/orbital-intelligence', icon: Globe },
    { label: 'Satellite Explorer', to: '/explore', icon: Compass },
    { label: 'Spacecraft Digital Twin', to: '/digital-twin', icon: Box },
    { label: 'Telemetry Intelligence', to: '/telemetry-intelligence', icon: Activity },
    { label: 'Anomaly Detection', to: '/anomaly-detection', icon: AlertTriangle },
    { label: 'Fault Diagnosis', to: '/fault-diagnosis', icon: ShieldAlert },
    { label: 'Predictive Health', to: '/predictive-health', icon: HeartPulse },
    { label: 'Alert Center', to: '/alert-center', icon: Bell, badge: alertCount },
    { label: 'Research & Analytics', to: '/research-analytics', icon: FlaskConical },
    { label: 'Engineering Reports', to: '/engineering-reports', icon: FileBarChart2 },
    { label: 'Settings', to: '/settings', icon: Settings },
  ];

  const handleSignOut = async () => {
    await logout();
    navigate('/auth', { replace: true });
  };

  const initials = (user?.fullName || 'SG')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#030B1A]/95 text-[#EEF6FF]">
      <div className="flex flex-col overflow-hidden">
        <div
          className={`flex h-16 items-center border-b border-[#153E63]/70 px-4 ${
            collapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          {collapsed ? (
            <Link
              to="/mission-control"
              className="flex h-9 w-9 items-center justify-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF]"
              title="SatGuard AI Mission Control"
            >
              <span className="font-display text-base font-bold text-[#13AAFF]">SG</span>
            </Link>
          ) : (
            <Link
              to="/"
              className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF]"
              title="SatGuard AI Landing Page"
            >
              <SatGuardLogo size="sm" />
            </Link>
          )}

          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden h-7 w-7 items-center justify-center rounded-lg border border-[#153E63]/80 bg-[#07182B]/80 text-[#91A9C1] transition hover:border-[#13AAFF]/60 hover:text-[#EEF6FF] lg:inline-flex"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#153E63] text-[#91A9C1] hover:text-[#EEF6FF] lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav
          aria-label="Mission Control Sidebar"
          className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onCloseMobile}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `group flex items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium transition ${
                    isActive
                      ? 'bg-gradient-to-r from-[#0755DB]/90 to-[#13AAFF]/75 text-[#EEF6FF] shadow-[0_0_20px_rgba(19,170,255,0.28)]'
                      : 'text-[#91A9C1] hover:bg-[#07182B]/85 hover:text-[#EEF6FF]'
                  }`
                }
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>

                {!collapsed && typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="ml-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-[#153E63]/70 p-3">
        {!collapsed && (
          <div className="relative overflow-hidden rounded-2xl border border-[#153E63]/85 bg-[#061326] p-3.5">
            <div className="pointer-events-none absolute -right-4 -top-4 h-24 w-24 rounded-full bg-[#13AAFF]/15 blur-xl" />
            <p className="relative text-xs font-semibold leading-snug text-[#EEF6FF]">
              Explore the
              <span className="block text-[#7AD6FF]">Spacecraft Digital Twin</span>
            </p>
            <Link
              to="/digital-twin"
              onClick={onCloseMobile}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#13AAFF]/50 bg-[#07182B]/90 px-3 py-1.5 text-xs font-semibold text-[#EEF6FF] transition hover:border-[#13AAFF] hover:bg-[#13AAFF]/15"
            >
              <span>Open 3D Twin</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
            </Link>
          </div>
        )}

        <div className="relative">
          <button
            type="button"
            onClick={() => setProfileMenuOpen((prev) => !prev)}
            className={`flex w-full items-center gap-2.5 rounded-xl border border-[#153E63]/75 bg-[#061326]/90 p-2 text-left transition hover:border-[#13AAFF]/55 ${
              collapsed ? 'justify-center' : 'justify-between'
            }`}
            aria-expanded={profileMenuOpen}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#13AAFF] to-[#0755DB] text-xs font-bold text-[#EEF6FF]">
                {initials || 'SG'}
              </span>
              {!collapsed && (
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-[#EEF6FF]">
                    {user?.fullName || 'Operator'}
                  </span>
                  <span className="block truncate text-[11px] text-[#91A9C1]">
                    {user?.role || 'Mission Analyst'}
                  </span>
                </span>
              )}
            </span>
          </button>

          {profileMenuOpen && (
            <div className="absolute bottom-14 left-0 right-0 z-30 rounded-xl border border-[#153E63] bg-[#07182B] p-1.5 shadow-2xl">
              <Link
                to="/settings"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onCloseMobile();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[#EEF6FF] hover:bg-[#0B2340]"
              >
                <Settings className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
                <span>Account Settings</span>
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-rose-300 hover:bg-rose-500/15"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden shrink-0 border-r border-[#153E63]/75 transition-[width] duration-200 lg:block ${
          collapsed ? 'w-[74px]' : 'w-[244px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#020713]/80 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full w-64 border-r border-[#153E63]">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
