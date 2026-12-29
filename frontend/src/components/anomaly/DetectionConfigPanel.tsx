import { useMemo, useState } from 'react';
import {
  CheckSquare,
  Cpu,
  Info,
  Play,
  Search,
  Settings2,
  Square,
} from 'lucide-react';
import type {
  AnomalyModelKind,
  DetectionParameters,
} from '../../types/anomaly';
import type {
  TelemetryChannelSchema,
  TelemetryRangeKey,
} from '../../types/telemetry';

interface DetectionConfigPanelProps {
  parameters: DetectionParameters;
  range: TelemetryRangeKey;
  channels: TelemetryChannelSchema[];
  selectedChannels: string[];
  isRunning: boolean;
  disabled: boolean;
  onChangeParameters: (next: DetectionParameters) => void;
  onChangeRange: (next: TelemetryRangeKey) => void;
  onToggleChannel: (channelId: string) => void;
  onSelectAllChannels: () => void;
  onClearChannels: () => void;
  onRunDetection: () => void;
}

const WINDOW_LABELS: Array<{ key: TelemetryRangeKey; label: string }> = [
  { key: '1h', label: '1 Hour' },
  { key: '6h', label: '6 Hours' },
  { key: '12h', label: '12 Hours' },
  { key: '24h', label: '24 Hours' },
  { key: '7d', label: '7 Days' },
];

export function DetectionConfigPanel({
  parameters,
  range,
  channels,
  selectedChannels,
  isRunning,
  disabled,
  onChangeParameters,
  onChangeRange,
  onToggleChannel,
  onSelectAllChannels,
  onClearChannels,
  onRunDetection,
}: DetectionConfigPanelProps) {
  const [channelQuery, setChannelQuery] = useState('');

  const availableChannels = useMemo(
    () => channels.filter((c) => c.available),
    [channels]
  );

  const filteredChannels = useMemo(() => {
    const q = channelQuery.trim().toLowerCase();
    if (!q) return availableChannels;
    return availableChannels.filter(
      (c) =>
        c.channelName.toLowerCase().includes(q) ||
        c.channelId.toLowerCase().includes(q) ||
        c.subsystem.toLowerCase().includes(q)
    );
  }, [availableChannels, channelQuery]);

  const setModel = (model: AnomalyModelKind) => {
    onChangeParameters({ ...parameters, model });
  };

  return (
    <aside className="flex h-full flex-col justify-between rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-4 backdrop-blur-md">
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-[#153E63]/70 pb-3">
          <div className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#EEF6FF]">
              Detection Configuration
            </h2>
          </div>
          <span className="rounded bg-[#082246] px-2 py-0.5 font-mono text-[10px] text-[#7AD6FF]">
            {selectedChannels.length}/{availableChannels.length || channels.length} ch
          </span>
        </div>

        <div>
          <label
            htmlFor="anom-model-select"
            className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[#91A9C1]"
          >
            <Cpu className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
            <span>Model Selection</span>
          </label>
          <select
            id="anom-model-select"
            value={parameters.model}
            onChange={(e) => setModel(e.target.value as AnomalyModelKind)}
            className="w-full rounded-xl border border-[#153E63] bg-[#040E1F]/90 px-3 py-2 text-xs font-medium text-[#EEF6FF] outline-none transition focus:border-[#13AAFF]"
          >
            <option value="isolation_forest">Isolation Forest (Multivariate)</option>
            <option value="statistical_threshold">Statistical Threshold (Z-Score)</option>
            <option value="rolling_statistical">Rolling Statistical Baseline</option>
          </select>
        </div>

        {parameters.model === 'isolation_forest' ? (
          <div className="space-y-3 rounded-xl border border-[#153E63]/75 bg-[#040E1F]/65 p-3">
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1 text-[#B7CCE0]">
                  Contamination Rate
                  <span title="Expected outlier fraction for Isolation Forest tree threshold">
                    <Info className="h-3 w-3 text-[#6E89A6]" aria-hidden="true" />
                  </span>
                </span>
                <span className="font-mono font-semibold text-[#7AD6FF]">
                  {parameters.contamination.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0.01}
                max={0.25}
                step={0.01}
                value={parameters.contamination}
                onChange={(e) =>
                  onChangeParameters({
                    ...parameters,
                    contamination: Number(e.target.value),
                  })
                }
                aria-label="Contamination Rate"
                className="w-full accent-[#13AAFF]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="anom-estimators"
                  className="mb-1 block text-[10px] text-[#91A9C1]"
                >
                  Estimators
                </label>
                <input
                  id="anom-estimators"
                  type="number"
                  min={25}
                  max={500}
                  step={25}
                  value={parameters.nEstimators}
                  onChange={(e) =>
                    onChangeParameters({
                      ...parameters,
                      nEstimators: Math.min(500, Math.max(25, Number(e.target.value) || 150)),
                    })
                  }
                  className="w-full rounded-lg border border-[#153E63] bg-[#040E1F] px-2.5 py-1.5 font-mono text-xs text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
                />
              </div>
              <div>
                <label
                  htmlFor="anom-seed"
                  className="mb-1 block text-[10px] text-[#91A9C1]"
                >
                  Random Seed
                </label>
                <input
                  id="anom-seed"
                  type="number"
                  min={0}
                  max={999999}
                  value={parameters.randomSeed}
                  onChange={(e) =>
                    onChangeParameters({
                      ...parameters,
                      randomSeed: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded-lg border border-[#153E63] bg-[#040E1F] px-2.5 py-1.5 font-mono text-xs text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3 rounded-xl border border-[#153E63]/75 bg-[#040E1F]/65 p-3">
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="text-[#B7CCE0]">Z-Score Threshold (sigma)</span>
                <span className="font-mono font-semibold text-[#7AD6FF]">
                  {parameters.zThreshold.toFixed(1)}σ
                </span>
              </div>
              <input
                type="range"
                min={1.5}
                max={6.0}
                step={0.1}
                value={parameters.zThreshold}
                onChange={(e) =>
                  onChangeParameters({
                    ...parameters,
                    zThreshold: Number(e.target.value),
                  })
                }
                aria-label="Z-Score Threshold"
                className="w-full accent-[#13AAFF]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              {parameters.model === 'rolling_statistical' && (
                <div>
                  <label
                    htmlFor="anom-roll-win"
                    className="mb-1 block text-[10px] text-[#91A9C1]"
                  >
                    Rolling Window
                  </label>
                  <input
                    id="anom-roll-win"
                    type="number"
                    min={3}
                    max={200}
                    value={parameters.rollingWindow}
                    onChange={(e) =>
                      onChangeParameters({
                        ...parameters,
                        rollingWindow: Math.min(200, Math.max(3, Number(e.target.value) || 12)),
                      })
                    }
                    className="w-full rounded-lg border border-[#153E63] bg-[#040E1F] px-2.5 py-1.5 font-mono text-xs text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
                  />
                </div>
              )}
              <div className={parameters.model === 'statistical_threshold' ? 'col-span-2' : ''}>
                <label
                  htmlFor="anom-min-samples"
                  className="mb-1 block text-[10px] text-[#91A9C1]"
                >
                  Minimum Samples
                </label>
                <input
                  id="anom-min-samples"
                  type="number"
                  min={2}
                  max={100}
                  value={parameters.minSamples}
                  onChange={(e) =>
                    onChangeParameters({
                      ...parameters,
                      minSamples: Math.min(100, Math.max(2, Number(e.target.value) || 4)),
                    })
                  }
                  className="w-full rounded-lg border border-[#153E63] bg-[#040E1F] px-2.5 py-1.5 font-mono text-xs text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
                />
              </div>
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="anom-window-select"
            className="mb-1.5 block text-[11px] font-medium text-[#91A9C1]"
          >
            Analysis Window
          </label>
          <select
            id="anom-window-select"
            value={range}
            onChange={(e) => onChangeRange(e.target.value as TelemetryRangeKey)}
            className="w-full rounded-xl border border-[#153E63] bg-[#040E1F]/90 px-3 py-2 text-xs font-medium text-[#EEF6FF] outline-none transition focus:border-[#13AAFF]"
          >
            {WINDOW_LABELS.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <span className="font-medium text-[#91A9C1]">Channels (Optional)</span>
            <div className="flex items-center gap-2 text-[10px]">
              <button
                type="button"
                onClick={onSelectAllChannels}
                className="text-[#7AD6FF] hover:underline"
              >
                All
              </button>
              <button
                type="button"
                onClick={onClearChannels}
                className="text-[#91A9C1] hover:text-[#EEF6FF]"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="relative mb-2">
            <Search
              className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#6E89A6]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={channelQuery}
              onChange={(e) => setChannelQuery(e.target.value)}
              placeholder="Select channels..."
              aria-label="Filter telemetry channels"
              className="w-full rounded-xl border border-[#153E63] bg-[#040E1F]/90 py-1.5 pl-8 pr-3 text-xs text-[#EEF6FF] placeholder-[#6E89A6] outline-none focus:border-[#13AAFF]"
            />
          </div>

          <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
            {filteredChannels.length === 0 ? (
              <p className="rounded-lg border border-[#153E63]/50 bg-[#040E1F]/60 p-2 text-[11px] text-[#91A9C1]">
                No ingested channels available for selection.
              </p>
            ) : (
              filteredChannels.map((ch) => {
                const checked = selectedChannels.includes(ch.channelId);
                return (
                  <button
                    key={ch.channelId}
                    type="button"
                    onClick={() => onToggleChannel(ch.channelId)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition ${
                      checked
                        ? 'border-[#13AAFF]/60 bg-[#092751]/75 text-[#EEF6FF]'
                        : 'border-transparent bg-[#040E1F]/55 text-[#91A9C1] hover:border-[#153E63] hover:text-[#EEF6FF]'
                    }`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-2">
                      {checked ? (
                        <CheckSquare className="h-3.5 w-3.5 shrink-0 text-[#13AAFF]" />
                      ) : (
                        <Square className="h-3.5 w-3.5 shrink-0 text-[#5C7694]" />
                      )}
                      <span className="truncate font-medium">{ch.channelName}</span>
                    </span>
                    <span className="ml-2 shrink-0 font-mono text-[10px] text-[#7AD6FF]">
                      {ch.channelId}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-[#B7CCE0]">
          <input
            type="checkbox"
            checked={parameters.includeAnnotations}
            onChange={(e) =>
              onChangeParameters({
                ...parameters,
                includeAnnotations: e.target.checked,
              })
            }
            className="h-3.5 w-3.5 rounded border-[#153E63] bg-[#040E1F] accent-[#13AAFF]"
          />
          <span>Include Anomaly Annotations</span>
        </label>

        <div>
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="text-[#91A9C1]">Chronological Train Split</span>
            <span className="font-mono text-[#7AD6FF]">
              {Math.round(parameters.trainSplitRatio * 100)}% /{' '}
              {Math.round((1 - parameters.trainSplitRatio) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={0.85}
            step={0.05}
            value={parameters.trainSplitRatio}
            onChange={(e) =>
              onChangeParameters({
                ...parameters,
                trainSplitRatio: Number(e.target.value),
              })
            }
            aria-label="Chronological Train Split Ratio"
            className="w-full accent-[#13AAFF]"
          />
        </div>
      </div>

      <button
        type="button"
        onClick={onRunDetection}
        disabled={isRunning || disabled}
        className="sg-primary-btn mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-[#EEF6FF] disabled:opacity-50"
      >
        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
        <span>{isRunning ? 'Analyzing Telemetry...' : 'Run Detection'}</span>
      </button>
    </aside>
  );
}
