import {
  ChevronLeft,
  ChevronRight,
  Orbit,
  RefreshCw,
  Satellite,
  Star,
} from 'lucide-react';
import type { PropagatedSatellite, SatelliteObjectType } from '../../types/mission';

export type CatalogViewTab = 'all' | 'favorites' | 'recent';

interface ExplorerCatalogTableProps {
  activeView: CatalogViewTab;
  onChangeView: (view: CatalogViewTab) => void;
  totalCatalogCount: number;
  favoritesCount: number;
  recentCount: number;
  paginatedSatellites: PropagatedSatellite[];
  totalFilteredCount: number;
  selectedNoradId: number | null;
  favorites: number[];
  page: number;
  totalPages: number;
  pageSize: number;
  onChangePage: (nextPage: number) => void;
  onSelectSatellite: (noradId: number) => void;
  onToggleFavorite: (noradId: number) => void;
  onOpenDetails: (noradId: number) => void;
  isLoading: boolean;
  isUnavailable: boolean;
  onResetFilters: () => void;
  onRetry: () => void;
}

function getTypeBadgeStyle(objectType: SatelliteObjectType): string {
  if (objectType === 'DEBRIS') {
    return 'border-amber-400/45 bg-amber-500/15 text-amber-300';
  }
  if (objectType === 'ROCKET BODY') {
    return 'border-violet-400/45 bg-violet-500/15 text-violet-300';
  }
  if (objectType === 'UNKNOWN') {
    return 'border-slate-400/45 bg-slate-500/15 text-slate-300';
  }
  return 'border-[#13AAFF]/45 bg-[#0755DB]/35 text-[#7AD6FF]';
}

function formatObjectTypeLabel(objectType: SatelliteObjectType): string {
  if (objectType === 'ROCKET BODY') return 'Rocket Body';
  if (objectType === 'DEBRIS') return 'Debris';
  if (objectType === 'UNKNOWN') return 'Unknown';
  return 'Payload';
}

export function ExplorerCatalogTable({
  activeView,
  onChangeView,
  totalCatalogCount,
  favoritesCount,
  recentCount,
  paginatedSatellites,
  totalFilteredCount,
  selectedNoradId,
  favorites,
  page,
  totalPages,
  pageSize,
  onChangePage,
  onSelectSatellite,
  onToggleFavorite,
  onOpenDetails,
  isLoading,
  isUnavailable,
  onResetFilters,
  onRetry,
}: ExplorerCatalogTableProps) {
  const startItem = totalFilteredCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endItem = Math.min(totalFilteredCount, page * pageSize);

  const pageNumbers: number[] = [];
  for (let p = 1; p <= totalPages; p += 1) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) {
      pageNumbers.push(p);
    }
  }

  return (
    <section
      aria-label="Satellite Catalog"
      className="sg-glass-panel flex flex-col justify-between rounded-2xl p-4"
    >
      <div>
        <div
          role="tablist"
          aria-label="Catalog View Tabs"
          className="flex flex-wrap items-center gap-4 border-b border-[#153E63]/75 pb-2.5 text-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'all'}
            onClick={() => onChangeView('all')}
            className={`relative pb-1 font-semibold transition ${
              activeView === 'all'
                ? 'text-[#EEF6FF] after:absolute after:-bottom-[11px] after:left-0 after:right-0 after:h-0.5 after:bg-[#13AAFF]'
                : 'text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            All Satellites ({totalCatalogCount})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'favorites'}
            onClick={() => onChangeView('favorites')}
            className={`relative pb-1 font-semibold transition ${
              activeView === 'favorites'
                ? 'text-[#EEF6FF] after:absolute after:-bottom-[11px] after:left-0 after:right-0 after:h-0.5 after:bg-[#13AAFF]'
                : 'text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            Favorites ({favoritesCount})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'recent'}
            onClick={() => onChangeView('recent')}
            className={`relative pb-1 font-semibold transition ${
              activeView === 'recent'
                ? 'text-[#EEF6FF] after:absolute after:-bottom-[11px] after:left-0 after:right-0 after:h-0.5 after:bg-[#13AAFF]'
                : 'text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            Recent ({recentCount})
          </button>
        </div>

        {isLoading && paginatedSatellites.length === 0 ? (
          <div className="flex h-72 flex-col items-center justify-center gap-2 text-xs text-[#91A9C1]">
            <RefreshCw className="h-6 w-6 animate-spin text-[#13AAFF]" aria-hidden="true" />
            <span>Loading orbital catalog records...</span>
          </div>
        ) : isUnavailable && totalCatalogCount === 0 ? (
          <div className="my-6 flex flex-col items-center justify-center gap-3 rounded-xl border border-rose-400/35 bg-rose-500/8 p-8 text-center text-xs text-rose-200">
            <Orbit className="h-7 w-7 text-rose-400" aria-hidden="true" />
            <p className="font-semibold text-[#EEF6FF]">Catalog Provider Unavailable</p>
            <p className="max-w-sm text-[#91A9C1]">
              Unable to load public orbital elements from upstream providers. No fabricated records are displayed.
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-lg border border-rose-400/50 bg-rose-500/20 px-3 py-1.5 font-semibold text-rose-100 hover:bg-rose-500/30"
            >
              Retry Catalog Sync
            </button>
          </div>
        ) : paginatedSatellites.length === 0 ? (
          <div className="my-6 flex flex-col items-center justify-center gap-3 rounded-xl border border-[#153E63]/70 bg-[#061326]/70 p-8 text-center text-xs text-[#91A9C1]">
            <Satellite className="h-7 w-7 text-[#13AAFF]" aria-hidden="true" />
            <p className="font-semibold text-[#EEF6FF]">
              {activeView === 'favorites'
                ? 'No Favorite Satellites Saved'
                : activeView === 'recent'
                  ? 'No Recently Inspected Satellites'
                  : 'No Satellites Match Active Filters'}
            </p>
            <p>
              {activeView === 'all'
                ? 'Adjust search keywords, category, object type, or operator filters.'
                : 'Select or favorite satellites from the catalog to populate this view.'}
            </p>
            {activeView === 'all' ? (
              <button
                type="button"
                onClick={onResetFilters}
                className="rounded-lg border border-[#13AAFF]/50 bg-[#07182B] px-3 py-1.5 font-semibold text-[#7AD6FF] hover:bg-[#13AAFF]/20"
              >
                Reset All Filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onChangeView('all')}
                className="rounded-lg border border-[#13AAFF]/50 bg-[#07182B] px-3 py-1.5 font-semibold text-[#7AD6FF] hover:bg-[#13AAFF]/20"
              >
                Browse All Satellites
              </button>
            )}
          </div>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#153E63]/65 text-[11px] font-semibold text-[#91A9C1]">
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">NORAD ID</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Altitude</th>
                  <th className="py-2 pr-3">Inclination</th>
                  <th className="py-2 pr-3">Operator</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#153E63]/40">
                {paginatedSatellites.map((sat) => {
                  const isSelected = sat.noradId === selectedNoradId;
                  const isFav = favorites.includes(sat.noradId);

                  return (
                    <tr
                      key={sat.noradId}
                      onClick={() => onSelectSatellite(sat.noradId)}
                      className={`cursor-pointer transition ${
                        isSelected
                          ? 'bg-[#0B2A52]/85 ring-1 ring-inset ring-[#13AAFF]/75'
                          : 'hover:bg-[#07182B]/70'
                      }`}
                    >
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#153E63] bg-[#061326] text-[#13AAFF]">
                            <Satellite className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                          <span className="max-w-[140px] truncate font-semibold text-[#EEF6FF]">
                            {sat.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[#7AD6FF]">{sat.noradId}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getTypeBadgeStyle(sat.objectType)}`}
                        >
                          {formatObjectTypeLabel(sat.objectType)}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[#EEF6FF]">
                        {Math.round(sat.altitudeKm).toLocaleString()} km
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[#EEF6FF]">
                        {sat.inclinationDeg.toFixed(1)}°
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`block max-w-[110px] truncate ${
                            sat.operator ? 'text-[#EEF6FF]' : 'text-[#91A9C1]/75'
                          }`}
                        >
                          {sat.operator ?? 'Unverified'}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavorite(sat.noradId);
                            }}
                            aria-label={
                              isFav ? `Remove ${sat.name} from favorites` : `Save ${sat.name} to favorites`
                            }
                            className="rounded-lg p-1 text-[#91A9C1] hover:text-amber-300"
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${
                                isFav ? 'fill-amber-400 text-amber-400' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenDetails(sat.noradId);
                            }}
                            title="Inspect in Orbital Intelligence"
                            aria-label={`Open ${sat.name} in Orbital Intelligence`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#153E63] bg-[#061326] text-[#91A9C1] transition hover:border-[#13AAFF] hover:text-[#EEF6FF]"
                          >
                            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#153E63]/60 pt-2.5 text-[11px] text-[#91A9C1]">
        <span>
          Showing {startItem}–{endItem} of {totalFilteredCount} satellites
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChangePage(Math.max(1, page - 1))}
            disabled={page <= 1}
            aria-label="Previous catalog page"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#153E63] bg-[#061326] text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF] disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {pageNumbers.map((num, idx) => {
            const prev = pageNumbers[idx - 1];
            const showEllipsis = typeof prev === 'number' && num - prev > 1;
            return (
              <span key={num} className="inline-flex items-center gap-1">
                {showEllipsis && <span className="px-1 text-[#91A9C1]">...</span>}
                <button
                  type="button"
                  onClick={() => onChangePage(num)}
                  className={`inline-flex h-7 min-w-[28px] items-center justify-center rounded-lg border px-1.5 font-mono text-[11px] font-semibold transition ${
                    page === num
                      ? 'border-[#13AAFF] bg-[#0755DB] text-[#EEF6FF]'
                      : 'border-[#153E63] bg-[#061326] text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF]'
                  }`}
                >
                  {num}
                </button>
              </span>
            );
          })}

          <button
            type="button"
            onClick={() => onChangePage(Math.min(totalPages, page + 1))}
            disabled={page >= totalPages}
            aria-label="Next catalog page"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#153E63] bg-[#061326] text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF] disabled:opacity-40"
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
