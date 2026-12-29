import { useMemo, useState } from 'react';
import { ChevronRight, ChevronUp, Search } from 'lucide-react';
import type { AnomalySeverity, DetectedAnomalyEvent } from '../../types/anomaly';

interface RecentAnomaliesPanelProps {
  anomalies: DetectedAnomalyEvent[];
  selectedAnomalyId: string | null;
  onSelectAnomaly: (anomalyId: string) => void;
}

function severityDotClass(severity: AnomalySeverity): string {
  if (severity === 'Critical') return 'bg-rose-500';
  if (severity === 'High') return 'bg-orange-400';
  if (severity === 'Medium') return 'bg-amber-400';
  return 'bg-sky-400';
}

function severityTextClass(severity: AnomalySeverity): string {
  if (severity === 'Critical') return 'text-rose-300';
  if (severity === 'High') return 'text-orange-300';
  if (severity === 'Medium') return 'text-amber-300';
  return 'text-sky-300';
}

export function RecentAnomaliesPanel({
  anomalies,
  selectedAnomalyId,
  onSelectAnomaly,
}: RecentAnomaliesPanelProps) {
  const [query, setQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | AnomalySeverity>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [expanded, setExpanded] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return anomalies.filter((item) => {
      if (severityFilter !== 'all' && item.severity !== severityFilter) return false;
      if (statusFilter !== 'all' && item.investigationStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.channelId.toLowerCase().includes(q) ||
        item.channelName.toLowerCase().includes(q) ||
        item.classification.toLowerCase().includes(q)
      );
    });
  }, [anomalies, query, severityFilter, statusFilter]);

  const visible = expanded ? filtered : filtered.slice(0, 6);

  return (
    <aside className="flex h-full flex-col rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-4 backdrop-blur-md">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#EEF6FF]">Recent Anomalies</h2>
        {filtered.length > 6 && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#7AD6FF] hover:underline"
          >
            {expanded ? (
              <>
                <span>Compress</span>
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              </>
            ) : (
              <span>View All ({filtered.length}) →</span>
            )}
          </button>
        )}
      </div>

      <div className="relative mb-2.5">
        <Search
          className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#6E89A6]"
          aria-hidden="true"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search anomaly ID or channel..."
          aria-label="Search anomalies"
          className="w-full rounded-xl border border-[#153E63] bg-[#040E1F]/90 py-1.5 pl-8 pr-3 text-xs text-[#EEF6FF] placeholder-[#6E89A6] outline-none focus:border-[#13AAFF]"
        />
      </div>

      <div className="mb-3 flex flex-wrap gap-1">
        {(['all', 'Critical', 'High', 'Medium', 'Low'] as const).map((sev) => (
          <button
            key={sev}
            type="button"
            onClick={() => setSeverityFilter(sev)}
            className={`rounded-lg px-2 py-0.5 text-[10px] font-medium transition ${
              severityFilter === sev
                ? 'bg-[#13AAFF] text-[#031024] font-semibold'
                : 'border border-[#153E63] bg-[#040E1F]/70 text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            {sev === 'all' ? 'All' : sev}
          </button>
        ))}

        <select
          aria-label="Filter investigation status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="ml-auto rounded-lg border border-[#153E63] bg-[#040E1F]/90 px-2 py-0.5 text-[10px] text-[#91A9C1] outline-none focus:border-[#13AAFF]"
        >
          <option value="all">All Status</option>
          <option value="open">Unclassified</option>
          <option value="under_review">Investigating</option>
          <option value="confirmed_fault">Resolved / Confirmed</option>
          <option value="false_positive">Insufficient Evidence</option>
        </select>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto pr-1">
        {visible.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#153E63] bg-[#040E1F]/45 p-4 text-center text-xs text-[#91A9C1]">
            No anomalies match active filters.
          </div>
        ) : (
          visible.map((item) => {
            const active = item.id === selectedAnomalyId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectAnomaly(item.id)}
                className={`flex w-full items-center justify-between rounded-xl border p-2.5 text-left transition ${
                  active
                    ? 'border-[#13AAFF] bg-[#08264E]/80 shadow-[0_0_16px_rgba(19,170,255,0.18)]'
                    : 'border-[#153E63]/70 bg-[#040E1F]/65 hover:border-[#2468A2]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${severityDotClass(
                        item.severity
                      )}`}
                    />
                    <span className="truncate font-mono text-xs font-semibold text-[#EEF6FF]">
                      {item.id}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-[#91A9C1]">
                    {item.timestamp.slice(11, 16)} UTC ·{' '}
                    <span className={severityTextClass(item.severity)}>
                      {item.severity}
                    </span>{' '}
                    · {item.channelId}
                  </p>
                </div>
                <ChevronRight
                  className={`ml-2 h-4 w-4 shrink-0 ${
                    active ? 'text-[#13AAFF]' : 'text-[#5C7694]'
                  }`}
                  aria-hidden="true"
                />
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
