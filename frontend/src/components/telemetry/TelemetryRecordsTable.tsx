import { ArrowUpDown, ChevronLeft, ChevronRight, ChevronUp, Code2, Search } from 'lucide-react';
import { DataClassificationBadge } from '../dashboard/DataClassificationBadge';
import type { NormalizedTelemetryRecord } from '../../types/telemetry';

interface TelemetryRecordsTableProps {
  records: NormalizedTelemetryRecord[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  sortDir: 'asc' | 'desc';
  searchQuery: string;
  subsystemFilter: string;
  classificationFilter: string;
  isLoading: boolean;
  onChangeSearch: (q: string) => void;
  onChangeSubsystem: (sub: string) => void;
  onChangeClassification: (cls: string) => void;
  onToggleSort: () => void;
  onPageChange: (page: number) => void;
  onInspectRecord: (record: NormalizedTelemetryRecord) => void;
  onCollapse?: () => void;
}

export function TelemetryRecordsTable({
  records,
  pagination,
  sortDir,
  searchQuery,
  subsystemFilter,
  classificationFilter,
  isLoading,
  onChangeSearch,
  onChangeSubsystem,
  onChangeClassification,
  onToggleSort,
  onPageChange,
  onInspectRecord,
  onCollapse,
}: TelemetryRecordsTableProps) {
  return (
    <section
      aria-label="Recent Telemetry Records"
      className="sg-glass-panel rounded-2xl p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#153E63]/70 pb-2.5">
        <div>
          <h2 className="font-display text-sm font-bold text-[#EEF6FF]">
            Recent Telemetry Records
          </h2>
          <p className="text-[10px] text-[#91A9C1]">
            {pagination.total} normalized observations matching filters · Click any row to inspect raw payload
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[#91A9C1]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="Filter records..."
              aria-label="Search telemetry records"
              className="h-7 w-36 rounded-lg border border-[#153E63] bg-[#040E1F] pl-7 pr-2 text-[11px] text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
            />
          </div>

          <select
            aria-label="Filter by subsystem"
            value={subsystemFilter}
            onChange={(e) => onChangeSubsystem(e.target.value)}
            className="h-7 rounded-lg border border-[#153E63] bg-[#040E1F] px-2 text-[11px] text-[#EEF6FF]"
          >
            <option value="all">All Subsystems</option>
            <option value="Thermal">Thermal</option>
            <option value="Electrical Power">Electrical Power</option>
            <option value="Communication">Communication</option>
            <option value="Attitude and Control">Attitude and Control</option>
            <option value="Onboard Computer">Onboard Computer</option>
            <option value="Propulsion">Propulsion</option>
          </select>

          <select
            aria-label="Filter by classification"
            value={classificationFilter}
            onChange={(e) => onChangeClassification(e.target.value)}
            className="h-7 rounded-lg border border-[#153E63] bg-[#040E1F] px-2 text-[11px] text-[#EEF6FF]"
          >
            <option value="all">All Classifications</option>
            <option value="HISTORICAL_REAL_DATA">HISTORICAL_REAL_DATA</option>
            <option value="OPERATOR_SUPPLIED_ORBIT_DATA">OPERATOR_SUPPLIED_ORBIT_DATA</option>
            <option value="SIMULATED_DATA">SIMULATED_DATA</option>
          </select>

          <button
            type="button"
            onClick={onToggleSort}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#153E63] bg-[#040E1F] px-2 text-[11px] text-[#7AD6FF] hover:border-[#13AAFF]"
          >
            <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
            <span>{sortDir === 'desc' ? 'Newest' : 'Oldest'}</span>
          </button>

          {onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#13AAFF]/50 bg-[#07264D] px-2.5 text-[11px] font-semibold text-[#EEF6FF] hover:border-[#13AAFF]"
            >
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Compress</span>
            </button>
          )}
        </div>
      </div>

      <div className="mt-2.5 overflow-x-auto">
        <table className="w-full min-w-[780px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#153E63]/70 text-[10px] uppercase tracking-wider text-[#91A9C1]">
              <th className="py-2 pr-3">Timestamp</th>
              <th className="py-2 pr-3">Mission / Spacecraft</th>
              <th className="py-2 pr-3">Channel</th>
              <th className="py-2 pr-3 text-right">Value</th>
              <th className="py-2 pr-3">Unit</th>
              <th className="py-2 pr-3">Quality</th>
              <th className="py-2 pr-3">Classification</th>
              <th className="py-2 pr-3">Source</th>
              <th className="py-2 text-right">Raw</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#153E63]/40 text-[11px]">
            {isLoading ? (
              <tr>
                <td colSpan={9} className="py-6 text-center text-[#91A9C1]">
                  Loading normalized telemetry records...
                </td>
              </tr>
            ) : records.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-6 text-center text-[#91A9C1]">
                  No telemetry records match current filters.
                </td>
              </tr>
            ) : (
              records.map((rec) => (
                <tr
                  key={rec.id}
                  onClick={() => onInspectRecord(rec)}
                  className="cursor-pointer transition hover:bg-[#071D38]/75"
                >
                  <td className="whitespace-nowrap py-2 pr-3 font-mono text-[10px] text-[#7AD6FF]">
                    {rec.timestamp.slice(0, 19).replace('T', ' ')} UTC
                  </td>
                  <td className="py-2 pr-3">
                    <span className="block font-medium text-[#EEF6FF]">{rec.missionId}</span>
                    <span className="block text-[9px] text-[#91A9C1]">{rec.spacecraftId}</span>
                  </td>
                  <td className="py-2 pr-3">
                    <span className="block font-semibold text-[#EEF6FF]">{rec.channelName}</span>
                    <span className="block font-mono text-[9px] text-[#91A9C1]">
                      {rec.channelId} · {rec.subsystem}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-right font-mono font-bold text-[#EEF6FF]">
                    {rec.value === null ? (
                      <span className="text-amber-300">MISSING</span>
                    ) : (
                      rec.value
                    )}
                  </td>
                  <td className="py-2 pr-3 font-mono text-[10px] text-[#91A9C1]">{rec.unit}</td>
                  <td className="py-2 pr-3">
                    <span
                      className={`rounded-full border px-1.5 py-0.5 font-mono text-[9px] ${
                        rec.qualityFlags.includes('VALID')
                          ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                          : 'border-amber-400/35 bg-amber-500/10 text-amber-300'
                      }`}
                    >
                      {rec.qualityFlags[0]}
                    </span>
                  </td>
                  <td className="py-2 pr-3">
                    <DataClassificationBadge classification={rec.dataClassification} compact />
                  </td>
                  <td className="max-w-[150px] truncate py-2 pr-3 text-[10px] text-[#91A9C1]">
                    {rec.sourceMetadata.sourceName}
                  </td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onInspectRecord(rec);
                      }}
                      title="Inspect raw telemetry record"
                      aria-label={`Inspect raw data for ${rec.sourceRecordId}`}
                      className="rounded-lg border border-[#153E63] bg-[#040E1F] p-1 text-[#7AD6FF] hover:border-[#13AAFF]"
                    >
                      <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-2.5 flex items-center justify-between border-t border-[#153E63]/60 pt-2 text-[11px] text-[#91A9C1]">
        <span>
          Page {pagination.page} of {pagination.totalPages} ({pagination.total} rows)
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={pagination.page <= 1}
            onClick={() => onPageChange(pagination.page - 1)}
            aria-label="Previous records page"
            className="rounded-lg border border-[#153E63] bg-[#040E1F] p-1 text-[#EEF6FF] disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => onPageChange(pagination.page + 1)}
            aria-label="Next records page"
            className="rounded-lg border border-[#153E63] bg-[#040E1F] p-1 text-[#EEF6FF] disabled:opacity-40"
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
