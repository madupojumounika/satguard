import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Maximize2,
  Menu,
  Minimize2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { MissionAlert, PropagatedSatellite } from '../../types/mission';

interface MissionTopbarProps {
  onOpenMobileMenu: () => void;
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

function formatUtcTimestamp(iso?: string | null): string {
  if (!iso) return 'Awaiting sync';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unavailable';
  const month = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  const day = String(d.getUTCDate()).padStart(2, '0');
  const year = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${month} ${day}, ${year} · ${hh}:${mm}:${ss} UTC`;
}

export function MissionTopbar({
  onOpenMobileMenu,
  searchQuery,
  onSearchChange,
  satellites = [],
  onSelectSatellite,
  connectionStatus,
  lastUpdated,
  onRefresh,
  isRefreshing = false,
  alerts = [],
}: MissionTopbarProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
  };

  const trimmed = searchQuery.trim().toLowerCase();
  const matchingSats = trimmed
    ? satellites
        .filter(
          (sat) =>
            sat.name.toLowerCase().includes(trimmed) ||
            String(sat.noradId).includes(trimmed)
        )
        .slice(0, 5)
    : [];

  const statusMeta =
    connectionStatus === 'error'
      ? { dot: 'bg-rose-400', label: 'Backend Unreachable', text: 'text-rose-300' }
      : connectionStatus === 'loading'
        ? { dot: 'bg-amber-400', label: 'Syncing API', text: 'text-amber-300' }
        : { dot: 'bg-emerald-400', label: 'API Connected', text: 'text-emerald-300' };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#153E63]/75 bg-[#020713]/85 px-4 backdrop-blur-md sm:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#153E63] bg-[#07182B]/80 text-[#EEF6FF] hover:border-[#13AAFF]/60 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="relative w-full max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#91A9C1]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search satellites, NORAD ID, missions..."
            aria-label="Search satellites and missions"
            className="h-9 w-full rounded-xl border border-[#153E63]/85 bg-[#061326]/90 pl-9 pr-8 text-xs text-[#EEF6FF] placeholder-[#91A9C1]/70 outline-none transition focus:border-[#13AAFF] focus:ring-1 focus:ring-[#13AAFF]/40"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#91A9C1] hover:text-[#EEF6FF]"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}

          {searchFocused && trimmed && (
            <div className="absolute left-0 right-0 top-11 z-40 rounded-xl border border-[#153E63] bg-[#07182B] p-1.5 shadow-2xl">
              {matchingSats.length > 0 ? (
                matchingSats.map((sat) => (
                  <button
                    key={sat.noradId}
                    type="button"
                    onMouseDown={() => {
                      onSelectSatellite?.(sat.noradId);
                      setSearchFocused(false);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-[#EEF6FF] hover:bg-[#0B2542]"
                  >
                    <span className="font-medium">{sat.name}</span>
                    <span className="font-mono text-[11px] text-[#7AD6FF]">
                      NORAD {sat.noradId} · {sat.altitudeKm.toFixed(0)} km
                    </span>
                  </button>
                ))
              ) : (
                <div className="px-3 py-2 text-xs text-[#91A9C1]">
                  No tracked satellites match &ldquo;{searchQuery}&rdquo;
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-4">
        <div className="hidden items-center gap-2 text-xs md:flex">
          <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} aria-hidden="true" />
          <span className={`font-medium ${statusMeta.text}`}>{statusMeta.label}</span>
          <span className="text-[#153E63]">|</span>
          <span className="text-[11px] text-[#91A9C1]">
            Last Updated:{' '}
            <span className="font-mono text-[#EEF6FF]">{formatUtcTimestamp(lastUpdated)}</span>
          </span>
        </div>

        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Refresh orbital & mission data"
            aria-label="Refresh mission data"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#153E63]/85 bg-[#061326]/90 text-[#91A9C1] transition hover:border-[#13AAFF]/65 hover:text-[#EEF6FF] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${isRefreshing ? 'animate-spin text-[#13AAFF]' : ''}`}
              aria-hidden="true"
            />
          </button>
        )}

        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Toggle system alerts notification panel"
            aria-expanded={notifOpen}
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#153E63]/85 bg-[#061326]/90 text-[#91A9C1] transition hover:border-[#13AAFF]/65 hover:text-[#EEF6FF]"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {alerts.length > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                {alerts.length}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-11 z-40 w-80 rounded-2xl border border-[#153E63] bg-[#07182B] p-3 shadow-2xl">
              <div className="mb-2 flex items-center justify-between border-b border-[#153E63]/70 pb-2">
                <span className="text-xs font-semibold text-[#EEF6FF]">System Alerts</span>
                <Link
                  to="/alert-center"
                  onClick={() => setNotifOpen(false)}
                  className="text-[11px] font-medium text-[#13AAFF] hover:underline"
                >
                  Open Alert Center →
                </Link>
              </div>
              {alerts.length === 0 ? (
                <p className="py-3 text-center text-xs text-[#91A9C1]">
                  No active alerts loaded.
                </p>
              ) : (
                <ul className="space-y-2">
                  {alerts.slice(0, 4).map((alert) => (
                    <li
                      key={alert.id}
                      className="rounded-xl border border-[#153E63]/75 bg-[#061326]/90 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#EEF6FF]">{alert.title}</span>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            alert.severity === 'Critical'
                              ? 'bg-rose-500/20 text-rose-300'
                              : alert.severity === 'Warning'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {alert.severity}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#91A9C1]">{alert.affectedTarget}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#153E63]/85 bg-[#061326]/90 text-[#91A9C1] transition hover:border-[#13AAFF]/65 hover:text-[#EEF6FF]"
        >
          {isFullscreen ? (
            <Minimize2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Maximize2 className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </header>
  );
}
