import { Fragment, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Eye,
  Play,
  RefreshCw,
  Search,
  Star,
} from 'lucide-react';
import type { PropagatedSatellite, SatelliteCategory } from '../../types/mission';
import type {
  CatalogSortKey,
  CategoryFilter,
  ObjectTypeFilter,
} from '../../types/orbital';
import { DataClassificationBadge } from '../dashboard/DataClassificationBadge';

interface SatelliteTrackingTabProps {
  satellites: PropagatedSatellite[];
  selectedNoradId: number | null;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  categoryFilter: CategoryFilter;
  onChangeCategoryFilter: (cat: CategoryFilter) => void;
  objectTypeFilter: ObjectTypeFilter;
  onChangeObjectTypeFilter: (objType: ObjectTypeFilter) => void;
  favorites: number[];
  favoritesOnly: boolean;
  onToggleFavoritesOnly: () => void;
  onToggleFavorite: (noradId: number) => void;
  sortKey: CatalogSortKey;
  onChangeSortKey: (key: CatalogSortKey) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  onInspectIn3D: (noradId: number) => void;
  onSendToSimulator: (noradId: number) => void;
}

const CATEGORIES: CategoryFilter[] = [
  'ALL',
  'Stations & Crewed',
  'Earth Observation',
  'Communications',
  'Navigation',
  'Science',
  'Debris',
  'Unknown',
];

const OBJECT_TYPES: ObjectTypeFilter[] = ['ALL', 'PAYLOAD', 'DEBRIS', 'ROCKET BODY', 'UNKNOWN'];

export function SatelliteTrackingTab({
  satellites,
  selectedNoradId,
  searchQuery,
  onChangeSearch,
  categoryFilter,
  onChangeCategoryFilter,
  objectTypeFilter,
  onChangeObjectTypeFilter,
  favorites,
  favoritesOnly,
  onToggleFavoritesOnly,
  onToggleFavorite,
  sortKey,
  onChangeSortKey,
  onRefresh,
  isRefreshing,
  onInspectIn3D,
  onSendToSimulator,
}: SatelliteTrackingTabProps) {
  const [expandedNorad, setExpandedNorad] = useState<number | null>(null);

  return (
    <section className="sg-glass-panel space-y-4 rounded-2xl p-4 sm:p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[230px] flex-1 sm:flex-initial">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#91A9C1]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="Filter by Name, NORAD ID, or Designator..."
              aria-label="Filter satellite tracking table"
              className="h-9 w-full rounded-xl border border-[#153E63] bg-[#061326] pl-9 pr-3 text-xs text-[#EEF6FF] placeholder-[#91A9C1]/70 outline-none focus:border-[#13AAFF]"
            />
          </div>

          <button
            type="button"
            onClick={onToggleFavoritesOnly}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition ${
              favoritesOnly
                ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                : 'border-[#153E63] bg-[#061326] text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            <Star
              className={`h-3.5 w-3.5 ${favoritesOnly ? 'fill-amber-400 text-amber-400' : ''}`}
              aria-hidden="true"
            />
            <span>Favorites ({favorites.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by object type"
            value={objectTypeFilter}
            onChange={(e) => onChangeObjectTypeFilter(e.target.value as ObjectTypeFilter)}
            className="h-9 rounded-xl border border-[#153E63] bg-[#061326] px-2.5 text-xs text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
          >
            {OBJECT_TYPES.map((t) => (
              <option key={t} value={t}>
                Type: {t}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 rounded-xl border border-[#153E63] bg-[#061326] px-2.5">
            <ArrowUpDown className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
            <select
              aria-label="Sort tracked satellites"
              value={sortKey}
              onChange={(e) => onChangeSortKey(e.target.value as CatalogSortKey)}
              className="h-9 bg-transparent text-xs text-[#EEF6FF] outline-none"
            >
              <option value="name" className="bg-[#061326]">Sort: Name</option>
              <option value="noradId" className="bg-[#061326]">Sort: NORAD ID</option>
              <option value="altitudeKm" className="bg-[#061326]">Sort: Altitude</option>
              <option value="inclinationDeg" className="bg-[#061326]">Sort: Inclination</option>
              <option value="orbitalPeriodMin" className="bg-[#061326]">Sort: Period</option>
              <option value="epochAgeHours" className="bg-[#061326]">Sort: Epoch Age</option>
            </select>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#13AAFF]/50 bg-[#07182B] px-3 text-xs font-semibold text-[#EEF6FF] hover:bg-[#13AAFF]/20 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#13AAFF] ${isRefreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh Catalog</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => onChangeCategoryFilter(cat as SatelliteCategory | 'ALL')}
            className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${
              categoryFilter === cat
                ? 'border-[#13AAFF] bg-[#0755DB]/75 text-[#EEF6FF]'
                : 'border-[#153E63] bg-[#061326] text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {satellites.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-[#153E63]/70 bg-[#061326]/70 p-8 text-center text-xs text-[#91A9C1]">
          <p>No satellites matched the active search, category, object type, or favorite filters.</p>
          <button
            type="button"
            onClick={() => {
              onChangeSearch('');
              onChangeCategoryFilter('ALL');
              onChangeObjectTypeFilter('ALL');
              if (favoritesOnly) onToggleFavoritesOnly();
            }}
            className="rounded-lg border border-[#13AAFF]/50 bg-[#07182B] px-3 py-1.5 text-xs font-semibold text-[#7AD6FF] hover:bg-[#13AAFF]/20"
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#153E63]/80 text-[11px] uppercase tracking-wider text-[#91A9C1]">
                <th className="py-2.5 pr-3">Fav</th>
                <th className="py-2.5 pr-4">Satellite</th>
                <th className="py-2.5 pr-4">NORAD / Intl</th>
                <th className="py-2.5 pr-4">Category / Type</th>
                <th className="py-2.5 pr-4">Altitude</th>
                <th className="py-2.5 pr-4">Inclination</th>
                <th className="py-2.5 pr-4">Epoch Age</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#153E63]/40">
              {satellites.map((sat) => {
                const isSelected = sat.noradId === selectedNoradId;
                const isFav = favorites.includes(sat.noradId);
                const isExpanded = expandedNorad === sat.noradId;

                return (
                  <Fragment key={sat.noradId}>
                    <tr
                      className={`transition ${
                        isSelected ? 'bg-[#13AAFF]/12' : 'hover:bg-[#07182B]/65'
                      }`}
                    >
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(sat.noradId)}
                          aria-label={isFav ? `Unfavorite ${sat.name}` : `Favorite ${sat.name}`}
                          className="p-1 text-[#91A9C1] hover:text-amber-300"
                        >
                          <Star
                            className={`h-4 w-4 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`}
                            aria-hidden="true"
                          />
                        </button>
                      </td>
                      <td className="py-2.5 pr-4">
                        <div className="font-semibold text-[#EEF6FF]">{sat.name}</div>
                        <div className="text-[10px] text-[#91A9C1]">
                          {sat.operator ?? 'Operator unverified in TLE'}
                        </div>
                      </td>
                      <td className="py-2.5 pr-4 font-mono">
                        <div className="text-[#7AD6FF]">{sat.noradId}</div>
                        <div className="text-[10px] text-[#91A9C1]">{sat.intlDesignator}</div>
                      </td>
                      <td className="py-2.5 pr-4">
                        <span className="block text-[#EEF6FF]">{sat.category}</span>
                        <span className="text-[10px] text-[#91A9C1]">{sat.objectType}</span>
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-[#EEF6FF]">
                        {sat.altitudeKm.toFixed(1)} km
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-[#EEF6FF]">
                        {sat.inclinationDeg.toFixed(2)}°
                      </td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                            sat.isStale
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {sat.epochAgeHours < 24
                            ? `${sat.epochAgeHours.toFixed(1)}h`
                            : `${(sat.epochAgeHours / 24).toFixed(1)}d`}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onInspectIn3D(sat.noradId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#13AAFF]/50 bg-[#0755DB]/75 px-2.5 py-1 text-[11px] font-semibold text-[#EEF6FF] hover:bg-[#13AAFF]"
                          >
                            <Eye className="h-3 w-3" aria-hidden="true" />
                            <span>3D View</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onSendToSimulator(sat.noradId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#153E63] bg-[#061326] px-2.5 py-1 text-[11px] text-[#EEF6FF] hover:border-[#13AAFF]"
                          >
                            <Play className="h-3 w-3 text-[#13AAFF]" aria-hidden="true" />
                            <span>Simulate</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpandedNorad(isExpanded ? null : sat.noradId)}
                            aria-label="Toggle raw TLE lines"
                            className="rounded-lg border border-[#153E63] bg-[#061326] p-1 text-[#91A9C1] hover:text-[#EEF6FF]"
                          >
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-[#020713]/85">
                        <td colSpan={8} className="px-4 py-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="font-mono text-[#7AD6FF]">
                              <div>{sat.line1}</div>
                              <div>{sat.line2}</div>
                            </div>
                            <DataClassificationBadge classification="REAL_PUBLIC_DATA" compact />
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
