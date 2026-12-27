import { Layers } from 'lucide-react';
import type { OrbitalCategoryCount, SatelliteCategory } from '../../types/mission';
import type { CategoryFilter } from '../../types/orbital';

interface SatelliteCategoriesPanelProps {
  categories: OrbitalCategoryCount[];
  totalCount: number;
  activeCategory: CategoryFilter;
  onSelectCategory: (cat: CategoryFilter) => void;
}

const CATEGORY_COLORS: Record<SatelliteCategory, string> = {
  'Earth Observation': '#13AAFF',
  Communications: '#38BDF8',
  Navigation: '#F59E0B',
  'Stations & Crewed': '#10B981',
  Science: '#8B5CF6',
  Debris: '#F43F5E',
  Unknown: '#94A3B8',
};

export function SatelliteCategoriesPanel({
  categories,
  totalCount,
  activeCategory,
  onSelectCategory,
}: SatelliteCategoriesPanelProps) {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;

  let cumulativePct = 0;
  const segments = categories.map((item) => {
    const startPct = cumulativePct;
    cumulativePct += item.percentage;
    const strokeLength = (item.percentage / 100) * circumference;
    const dashOffset = -(startPct / 100) * circumference;
    return {
      ...item,
      color: CATEGORY_COLORS[item.category] ?? '#7AD6FF',
      strokeDasharray: `${Math.max(0, strokeLength - 2)} ${circumference}`,
      strokeDashoffset: dashOffset,
    };
  });

  return (
    <section
      aria-label="Satellite Categories"
      className="sg-glass-panel flex flex-col justify-between overflow-hidden rounded-2xl p-3.5 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 shrink-0 text-[#13AAFF]" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-[#EEF6FF]">
            Satellite Categories
          </h2>
        </div>

        <span className="text-[10px] font-medium text-[#91A9C1]">
          Catalog Metadata
        </span>
      </div>

      {categories.length === 0 ? (
        <div className="my-8 text-center text-xs text-[#91A9C1]">
          No category distribution available for current catalog state.
        </div>
      ) : (
        <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row">
          <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
            <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="#0B2340"
                strokeWidth="10"
              />
              {segments.map((seg) => (
                <circle
                  key={seg.category}
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="10"
                  strokeDasharray={seg.strokeDasharray}
                  strokeDashoffset={seg.strokeDashoffset}
                  className="cursor-pointer transition-opacity hover:opacity-80"
                  onClick={() =>
                    onSelectCategory(
                      activeCategory === seg.category ? 'ALL' : seg.category
                    )
                  }
                />
              ))}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-display text-base font-bold leading-none text-[#EEF6FF]">
                {totalCount}
              </span>
              <span className="mt-0.5 text-[9px] text-[#91A9C1]">In Catalog</span>
            </div>
          </div>

          <ul className="w-full min-w-0 flex-1 space-y-1 text-[11px] sm:w-auto">
            {segments.map((seg) => {
              const selected = activeCategory === seg.category;
              return (
                <li key={seg.category} className="min-w-0">
                  <button
                    type="button"
                    onClick={() =>
                      onSelectCategory(selected ? 'ALL' : seg.category)
                    }
                    className={`flex w-full min-w-0 items-center justify-between gap-1.5 rounded-lg px-1.5 py-1 text-left transition ${
                      selected
                        ? 'bg-[#13AAFF]/20 text-[#EEF6FF]'
                        : 'hover:bg-[#07182B]'
                    }`}
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="truncate text-[#91A9C1]">
                        {seg.category}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] font-semibold text-[#EEF6FF]">
                      {seg.count} ({seg.percentage.toFixed(0)}%)
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
