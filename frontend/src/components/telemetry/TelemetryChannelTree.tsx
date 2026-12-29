import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Compass,
  Cpu,
  Flame,
  GitCompare,
  Radio,
  Search,
  Thermometer,
  Zap,
} from 'lucide-react';
import type {
  TelemetryChannelSchema,
  TelemetrySubsystem,
} from '../../types/telemetry';

interface TelemetryChannelTreeProps {
  channels: TelemetryChannelSchema[];
  selectedChannelIds: string[];
  onToggleChannel: (channelId: string) => void;
  onSelectCategory: (subsystem: TelemetrySubsystem) => void;
  onClearSelection: () => void;
  onCompareSelected: () => void;
}

const SUBSYSTEM_ORDER: TelemetrySubsystem[] = [
  'Thermal',
  'Electrical Power',
  'Communication',
  'Attitude and Control',
  'Onboard Computer',
  'Propulsion',
];

const SUBSYSTEM_META: Record<
  TelemetrySubsystem,
  { icon: typeof Thermometer; color: string }
> = {
  Thermal: { icon: Thermometer, color: 'text-[#38BDF8]' },
  'Electrical Power': { icon: Zap, color: 'text-amber-400' },
  Communication: { icon: Radio, color: 'text-violet-400' },
  'Attitude and Control': { icon: Compass, color: 'text-emerald-400' },
  'Onboard Computer': { icon: Cpu, color: 'text-sky-300' },
  Propulsion: { icon: Flame, color: 'text-rose-400' },
};

export function TelemetryChannelTree({
  channels,
  selectedChannelIds,
  onToggleChannel,
  onSelectCategory,
  onClearSelection,
  onCompareSelected,
}: TelemetryChannelTreeProps) {
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    Thermal: true,
    'Electrical Power': true,
    Communication: true,
    'Attitude and Control': true,
    'Onboard Computer': true,
    Propulsion: true,
  });

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SUBSYSTEM_ORDER.map((sub) => {
      const subChannels = channels.filter((c) => c.subsystem === sub);
      const filtered = !q
        ? subChannels
        : subChannels.filter(
            (c) =>
              c.channelName.toLowerCase().includes(q) ||
              c.channelId.toLowerCase().includes(q) ||
              c.description.toLowerCase().includes(q)
          );
      return { subsystem: sub, channels: filtered, totalInSub: subChannels.length };
    }).filter((g) => g.totalInSub > 0 && g.channels.length > 0);
  }, [channels, search]);

  return (
    <aside
      aria-label="Telemetry Channels Explorer"
      className="flex h-full flex-col justify-between rounded-2xl border border-[#1E4E7B]/55 bg-[#041024]/70 p-3.5 backdrop-blur-md"
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-[#153E63]/65 pb-2">
          <h2 className="font-display text-sm font-bold text-[#EEF6FF]">
            Telemetry Channels
          </h2>
          {selectedChannelIds.length > 0 && (
            <button
              type="button"
              onClick={onClearSelection}
              className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-[#7AD6FF] hover:bg-[#071D38]"
            >
              Clear ({selectedChannelIds.length})
            </button>
          )}
        </div>

        <div className="relative mt-2.5">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#91A9C1]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search channels..."
            aria-label="Search telemetry channels"
            className="h-8 w-full rounded-xl border border-[#153E63] bg-[#030B18]/85 pl-8 pr-2.5 text-xs text-[#EEF6FF] placeholder-[#91A9C1]/65 outline-none focus:border-[#13AAFF]"
          />
        </div>

        <div className="mt-2.5 flex-1 space-y-2 overflow-y-auto pr-1 text-xs">
          {groups.length === 0 ? (
            <p className="rounded-xl border border-[#153E63]/55 bg-[#030B18]/70 p-3 text-center text-[11px] text-[#91A9C1]">
              No matching channels in this schema.
            </p>
          ) : (
            groups.map(({ subsystem, channels: subChannels }) => {
              const isOpen = search.trim().length > 0 || (expanded[subsystem] ?? true);
              const meta = SUBSYSTEM_META[subsystem];
              const Icon = meta.icon;

              return (
                <div key={subsystem} className="space-y-1">
                  <div className="flex items-center justify-between gap-1 px-1 py-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpanded((prev) => ({ ...prev, [subsystem]: !isOpen }))
                      }
                      aria-expanded={isOpen}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11px] font-bold text-[#EEF6FF]"
                    >
                      {isOpen ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                      )}
                      <Icon className={`h-3.5 w-3.5 shrink-0 ${meta.color}`} aria-hidden="true" />
                      <span className="truncate">{subsystem}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectCategory(subsystem)}
                      className="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold text-[#7AD6FF] hover:bg-[#07264D]"
                    >
                      All
                    </button>
                  </div>

                  {isOpen && (
                    <ul className="space-y-1 pl-3">
                      {subChannels.map((ch) => {
                        const checked = selectedChannelIds.includes(ch.channelId);
                        return (
                          <li key={ch.channelId}>
                            <label
                              title={`${ch.description} | ID: ${ch.channelId} | ${ch.sampleCount} samples (${ch.missingPct}% missing)`}
                              className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2 py-1.5 transition ${
                                checked
                                  ? 'border-[#13AAFF]/55 bg-[#07264D]/75 text-[#EEF6FF]'
                                  : 'border-transparent text-[#91A9C1] hover:bg-[#07182B]/70 hover:text-[#EEF6FF]'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={!ch.available}
                                  onChange={() => onToggleChannel(ch.channelId)}
                                  className="h-3.5 w-3.5 shrink-0 rounded accent-[#13AAFF]"
                                />
                                <span className="truncate text-[11px] font-medium">
                                  {ch.channelName}
                                </span>
                              </span>
                              <span className="shrink-0 font-mono text-[9px] text-[#7AD6FF]">
                                {ch.available ? ch.channelId : 'Schema'}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="mt-3 border-t border-[#153E63]/65 pt-2.5">
        <button
          type="button"
          onClick={onCompareSelected}
          disabled={selectedChannelIds.length === 0}
          className="sg-primary-btn flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#EEF6FF] disabled:opacity-45"
        >
          <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Compare Channels</span>
        </button>
      </div>
    </aside>
  );
}
