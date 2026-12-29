import { useState } from 'react';
import { ChevronRight, ChevronUp } from 'lucide-react';
import type { DetectedAnomalyEvent } from '../../types/anomaly';

interface DetectedAnomaliesTableProps {
  events: DetectedAnomalyEvent[];
  selectedEventId: string | null;
  onSelectEvent: (eventId: string) => void;
}

function severityBadgeClass(severity: DetectedAnomalyEvent['severity']): string {
  if (severity === 'Critical') {
    return 'border-rose-400/50 bg-rose-500/20 text-rose-200';
  }
  if (severity === 'High') {
    return 'border-orange-400/50 bg-orange-500/20 text-orange-200';
  }
  if (severity === 'Medium') {
    return 'border-amber-400/50 bg-amber-500/20 text-amber-200';
  }
  return 'border-sky-400/50 bg-sky-500/20 text-sky-200';
}

export function DetectedAnomaliesTable({
  events,
  selectedEventId,
  onSelectEvent,
}: DetectedAnomaliesTableProps) {
  const [expanded, setExpanded] = useState(false);

  const visibleEvents = expanded ? events : events.slice(0, 5);

  return (
    <section className="flex flex-col rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-4 backdrop-blur-md">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#EEF6FF]">
            Detected Anomalies
          </h2>
          <p className="text-[11px] text-[#8EA7C0]">
            {events.length} flagged event{events.length === 1 ? '' : 's'} sorted by severity
          </p>
        </div>

        {events.length > 5 && (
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
              <span>View All ({events.length}) →</span>
            )}
          </button>
        )}
      </div>

      {events.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[#153E63] bg-[#040E1F]/45 p-6 text-center text-xs text-[#91A9C1]">
          No anomalies exceeded configured thresholds in this analysis window.
        </div>
      ) : (
        <div className={expanded ? 'max-h-80 overflow-y-auto pr-1' : 'overflow-x-auto'}>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#153E63]/80 text-[11px] text-[#8EA7C0]">
                <th className="pb-2 font-medium">Time</th>
                <th className="pb-2 font-medium">Severity</th>
                <th className="pb-2 font-medium">Channel</th>
                <th className="pb-2 text-right font-medium">Score</th>
                <th className="pb-2 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#153E63]/50">
              {visibleEvents.map((evt) => {
                const isSelected = evt.id === selectedEventId;
                return (
                  <tr
                    key={evt.id}
                    onClick={() => onSelectEvent(evt.id)}
                    className={`cursor-pointer transition ${
                      isSelected
                        ? 'bg-[#092751]/75'
                        : 'hover:bg-[#071D3D]/55'
                    }`}
                  >
                    <td className="py-2 font-mono text-[11px] text-[#D8E7F6]">
                      {evt.timestamp.slice(11, 16)}
                    </td>
                    <td className="py-2">
                      <span
                        className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-semibold ${severityBadgeClass(
                          evt.severity
                        )}`}
                      >
                        {evt.severity}
                      </span>
                    </td>
                    <td className="max-w-[140px] truncate py-2 font-medium text-[#EEF6FF]">
                      <span title={evt.channelName}>{evt.channelName}</span>
                    </td>
                    <td className="py-2 text-right font-mono text-[11px] text-[#7AD6FF]">
                      {evt.confidencePct.toFixed(1)}%
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEvent(evt.id);
                        }}
                        className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#13AAFF] hover:text-[#7AD6FF]"
                      >
                        <span>View</span>
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
