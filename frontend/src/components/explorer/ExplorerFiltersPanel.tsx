import { Filter, RefreshCw, Search, Star } from 'lucide-react';
import type { CategoryFilter, ObjectTypeFilter } from '../../types/orbital';

export type ExplorerSortKey =
  | 'nameAsc'
  | 'nameDesc'
  | 'noradId'
  | 'altitudeDesc'
  | 'altitudeAsc'
  | 'inclination'
  | 'period'
  | 'epochAge';

interface ExplorerFiltersPanelProps {
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  categoryFilter: CategoryFilter;
  onChangeCategory: (cat: CategoryFilter) => void;
  objectTypeFilter: ObjectTypeFilter;
  onChangeObjectType: (type: ObjectTypeFilter) => void;
  operatorFilter: string;
  onChangeOperator: (op: string) => void;
  availableOperators: string[];
  sortKey: ExplorerSortKey;
  onChangeSortKey: (key: ExplorerSortKey) => void;
  favoritesOnly: boolean;
  onToggleFavoritesOnly: () => void;
  onResetAll: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

const CATEGORY_OPTIONS: Array<{ value: CategoryFilter; label: string }> = [
  { value: 'ALL', label: 'All Categories' },
  { value: 'Stations & Crewed', label: 'Stations & Crewed' },
  { value: 'Earth Observation', label: 'Earth Observation' },
  { value: 'Communications', label: 'Communications' },
  { value: 'Navigation', label: 'Navigation' },
  { value: 'Science', label: 'Science' },
  { value: 'Debris', label: 'Debris' },
  { value: 'Unknown', label: 'Unknown' },
];

const OBJECT_TYPE_OPTIONS: Array<{ value: ObjectTypeFilter; label: string }> = [
  { value: 'ALL', label: 'All Types' },
  { value: 'PAYLOAD', label: 'Payload' },
  { value: 'DEBRIS', label: 'Debris' },
  { value: 'ROCKET BODY', label: 'Rocket Body' },
  { value: 'UNKNOWN', label: 'Unknown' },
];

export function ExplorerFiltersPanel({
  searchQuery,
  onChangeSearch,
  categoryFilter,
  onChangeCategory,
  objectTypeFilter,
  onChangeObjectType,
  operatorFilter,
  onChangeOperator,
  availableOperators,
  sortKey,
  onChangeSortKey,
  favoritesOnly,
  onToggleFavoritesOnly,
  onResetAll,
  onRefresh,
  isRefreshing,
}: ExplorerFiltersPanelProps) {
  return (
    <aside
      aria-label="Satellite Explorer Filters"
      className="sg-glass-panel flex flex-col justify-between rounded-2xl p-4"
    >
      <div className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-[#EEF6FF]">Filters</h2>
          </div>
          <button
            type="button"
            onClick={onResetAll}
            className="text-[11px] font-medium text-[#13AAFF] hover:text-[#7AD6FF]"
          >
            Reset All
          </button>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#91A9C1]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Search satellites..."
            aria-label="Filter catalog by name or NORAD ID"
            className="h-9 w-full rounded-xl border border-[#153E63] bg-[#061326] pl-8 pr-3 text-xs text-[#EEF6FF] placeholder-[#91A9C1]/70 outline-none focus:border-[#13AAFF]"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="explorer-cat-select"
            className="block text-[11px] font-medium text-[#91A9C1]"
          >
            Category
          </label>
          <select
            id="explorer-cat-select"
            value={categoryFilter}
            onChange={(e) => onChangeCategory(e.target.value as CategoryFilter)}
            className="h-9 w-full rounded-xl border border-[#153E63] bg-[#061326] px-2.5 text-xs text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="explorer-type-select"
            className="block text-[11px] font-medium text-[#91A9C1]"
          >
            Object Type
          </label>
          <select
            id="explorer-type-select"
            value={objectTypeFilter}
            onChange={(e) => onChangeObjectType(e.target.value as ObjectTypeFilter)}
            className="h-9 w-full rounded-xl border border-[#153E63] bg-[#061326] px-2.5 text-xs text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
          >
            {OBJECT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="explorer-op-select"
            className="block text-[11px] font-medium text-[#91A9C1]"
          >
            Operator
          </label>
          <select
            id="explorer-op-select"
            value={operatorFilter}
            onChange={(e) => onChangeOperator(e.target.value)}
            className="h-9 w-full rounded-xl border border-[#153E63] bg-[#061326] px-2.5 text-xs text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
          >
            <option value="ALL">All Operators</option>
            {availableOperators.map((op) => (
              <option key={op} value={op}>
                {op}
              </option>
            ))}
            <option value="UNVERIFIED">Unverified Only</option>
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="explorer-sort-select"
            className="block text-[11px] font-medium text-[#91A9C1]"
          >
            Sort By
          </label>
          <select
            id="explorer-sort-select"
            value={sortKey}
            onChange={(e) => onChangeSortKey(e.target.value as ExplorerSortKey)}
            className="h-9 w-full rounded-xl border border-[#153E63] bg-[#061326] px-2.5 text-xs text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
          >
            <option value="nameAsc">Name (A-Z)</option>
            <option value="nameDesc">Name (Z-A)</option>
            <option value="noradId">NORAD ID</option>
            <option value="altitudeDesc">Altitude (High-Low)</option>
            <option value="altitudeAsc">Altitude (Low-High)</option>
            <option value="inclination">Inclination</option>
            <option value="period">Orbital Period</option>
            <option value="epochAge">Epoch Age</option>
          </select>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-[#153E63]/70 bg-[#061326]/70 px-3 py-2">
          <span className="flex items-center gap-2 text-xs text-[#EEF6FF]">
            <Star className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            Favorites Only
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={favoritesOnly}
            aria-label="Toggle favorites only"
            onClick={onToggleFavoritesOnly}
            className={`relative h-5 w-9 rounded-full transition ${
              favoritesOnly ? 'bg-[#13AAFF]' : 'bg-[#153E63]'
            }`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-[#EEF6FF] transition-transform ${
                favoritesOnly ? 'left-[18px]' : 'left-0.5'
              }`}
            />
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={onRefresh}
        disabled={isRefreshing}
        className="sg-primary-btn mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold text-[#EEF6FF] disabled:opacity-50"
      >
        <RefreshCw
          className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        <span>{isRefreshing ? 'Refreshing Catalog...' : 'Refresh Catalog'}</span>
      </button>
    </aside>
  );
}
