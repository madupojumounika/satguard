import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Cpu,
  History,
  Maximize2,
  Minimize2,
  RefreshCw,
  Send,
  ShieldCheck,
  Thermometer,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Brush,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DataClassificationBadge } from '../dashboard/DataClassificationBadge';
import type {
  ComponentHealthDetail,
  DigitalTwinStateResponse,
  TwinTelemetryChannel,
  TwinTimeRange,
} from '../../types/digitalTwin';

export type EngineeringBottomTab = 'telemetry' | 'health' | 'anomalies' | 'events';

interface EngineeringTelemetryPanelProps {
  twinState: DigitalTwinStateResponse | null;
  selectedComponent: ComponentHealthDetail | null;
  timeRange: TwinTimeRange;
  onChangeTimeRange: (range: TwinTimeRange) => void;
  onSelectComponent: (id: string) => void;
  onRefresh: () => void;
  onSaveInvestigation: (payload: {
    componentId: string;
    componentName: string;
    anomalyId?: string;
    status: 'Open' | 'Investigating' | 'Resolved';
    note: string;
  }) => Promise<void>;
  noradQuerySuffix: string;
}

const CHANNEL_META: Record<
  TwinTelemetryChannel,
  { color: string; title: string; unit: string }
> = {
  temperature: { color: '#13AAFF', title: 'Temperature Trend', unit: '°C' },
  power: { color: '#A78BFA', title: 'Power Consumption', unit: 'W' },
  voltage: { color: '#38BDF8', title: 'Bus Voltage', unit: 'V' },
  current: { color: '#F59E0B', title: 'Solar Array Current', unit: 'A' },
  batterySoc: { color: '#10B981', title: 'Battery SoC', unit: '%' },
  commsSnr: { color: '#F43F5E', title: 'Comms Downlink SNR', unit: 'dB' },
};

export function EngineeringTelemetryPanel({
  twinState,
  selectedComponent,
  timeRange,
  onChangeTimeRange,
  onSelectComponent,
  onRefresh,
  onSaveInvestigation,
  noradQuerySuffix,
}: EngineeringTelemetryPanelProps) {
  const [activeTab, setActiveTab] = useState<EngineeringBottomTab>('telemetry');
  const [panelState, setPanelState] = useState<'collapsed' | 'compact' | 'expanded'>('compact');
  const [leftChannel, setLeftChannel] = useState<TwinTelemetryChannel>('temperature');
  const [rightChannel, setRightChannel] = useState<TwinTelemetryChannel>('power');
  const [enableZoomBrush, setEnableZoomBrush] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [noteStatus, setNoteStatus] = useState<'Open' | 'Investigating' | 'Resolved'>(
    'Investigating'
  );
  const [savingNote, setSavingNote] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (noteText.trim().length < 3) return;
    setSavingNote(true);
    try {
      const targetComp = selectedComponent ?? twinState?.components[0];
      if (!targetComp) return;
      const mappedAnomaly = twinState?.anomalies.find((a) =>
        a.mappedComponentIds.includes(targetComp.id)
      );
      await onSaveInvestigation({
        componentId: targetComp.id,
        componentName: targetComp.name,
        anomalyId: mappedAnomaly?.id,
        status: noteStatus,
        note: noteText.trim(),
      });
      setNoteText('');
    } finally {
      setSavingNote(false);
    }
  };

  const telemetryPoints = twinState?.telemetry?.points ?? [];
  const latestPoint = telemetryPoints[telemetryPoints.length - 1] ?? null;

  return (
    <section
      aria-label="Engineering Telemetry Panel"
      className="sg-glass-panel rounded-2xl border border-[#153E63]/80"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'telemetry', label: 'Telemetry', icon: Activity },
              { id: 'health', label: 'Component Health', icon: ShieldCheck },
              { id: 'anomalies', label: 'Anomaly Timeline', icon: AlertTriangle },
              { id: 'events', label: 'Event History', icon: History },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id && panelState !== 'collapsed';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (panelState === 'collapsed') setPanelState('compact');
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-semibold transition ${
                  active
                    ? 'border border-[#13AAFF]/55 bg-[#07264D] text-[#EEF6FF]'
                    : 'text-[#91A9C1] hover:bg-[#07182B] hover:text-[#EEF6FF]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {activeTab === 'telemetry' && panelState !== 'collapsed' && (
            <>
              <div className="inline-flex rounded-lg border border-[#153E63] bg-[#040E1F] p-0.5 text-[10px]">
                {(['15m', '30m', '60m'] as TwinTimeRange[]).map((rng) => (
                  <button
                    key={rng}
                    type="button"
                    onClick={() => onChangeTimeRange(rng)}
                    className={`rounded-md px-2 py-0.5 font-mono transition ${
                      timeRange === rng
                        ? 'bg-[#0755DB] text-[#EEF6FF]'
                        : 'text-[#91A9C1] hover:text-[#EEF6FF]'
                    }`}
                  >
                    {rng}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setEnableZoomBrush((z) => !z)}
                className={`rounded-lg border px-2 py-1 text-[10px] font-medium transition ${
                  enableZoomBrush
                    ? 'border-[#13AAFF] bg-[#07264D] text-[#7AD6FF]'
                    : 'border-[#153E63] bg-[#040E1F] text-[#91A9C1]'
                }`}
              >
                Zoom Brush
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1 rounded-lg border border-[#153E63] bg-[#040E1F] px-2 py-1 text-[10px] text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF]"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>Sync</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setPanelState((prev) => (prev === 'expanded' ? 'compact' : 'expanded'))
            }
            title={panelState === 'expanded' ? 'Compact panel' : 'Expand panel'}
            aria-label={panelState === 'expanded' ? 'Compact panel' : 'Expand panel'}
            className="rounded-lg border border-[#153E63] bg-[#040E1F] p-1 text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF]"
          >
            {panelState === 'expanded' ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setPanelState((prev) => (prev === 'collapsed' ? 'compact' : 'collapsed'))
            }
            title={panelState === 'collapsed' ? 'Expand bottom panel' : 'Collapse bottom panel'}
            aria-label={
              panelState === 'collapsed' ? 'Expand bottom panel' : 'Collapse bottom panel'
            }
            className="rounded-lg border border-[#153E63] bg-[#040E1F] p-1 text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF]"
          >
            {panelState === 'collapsed' ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {panelState !== 'collapsed' && (
        <div
          className={`border-t border-[#153E63]/65 px-3.5 py-2.5 ${
            panelState === 'expanded' ? 'min-h-[300px]' : ''
          }`}
        >
          {activeTab === 'telemetry' && (
            <div className="space-y-2">
              {!twinState?.telemetry ? (
                <div className="flex h-36 items-center justify-center rounded-xl border border-[#153E63]/65 bg-[#040E1F] text-xs text-[#91A9C1]">
                  No telemetry stream connected under the No Telemetry scenario.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                  <div className="rounded-xl border border-[#153E63]/75 bg-[#040E1F]/80 p-2.5 lg:col-span-4">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#EEF6FF]">
                        <Thermometer className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
                        <span>{CHANNEL_META[leftChannel].title}</span>
                      </div>
                      <select
                        aria-label="Primary telemetry chart channel"
                        value={leftChannel}
                        onChange={(e) => setLeftChannel(e.target.value as TwinTelemetryChannel)}
                        className="rounded-md border border-[#153E63] bg-[#020713] px-1.5 py-0.5 text-[10px] text-[#7AD6FF]"
                      >
                        <option value="temperature">Temperature (°C)</option>
                        <option value="voltage">Voltage (V)</option>
                        <option value="commsSnr">Comms SNR (dB)</option>
                      </select>
                    </div>
                    <div className={panelState === 'expanded' ? 'h-44 w-full' : 'h-28 w-full'}>
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={telemetryPoints}>
                          <defs>
                            <linearGradient id="sgLeftGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={CHANNEL_META[leftChannel].color} stopOpacity={0.35} />
                              <stop offset="95%" stopColor={CHANNEL_META[leftChannel].color} stopOpacity={0.0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid stroke="#153E63" strokeOpacity={0.3} strokeDasharray="3 3" />
                          <XAxis dataKey="label" stroke="#91A9C1" tick={{ fontSize: 9 }} />
                          <YAxis domain={['auto', 'auto']} stroke="#91A9C1" tick={{ fontSize: 9 }} width={30} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#07182B',
                              borderColor: '#153E63',
                              borderRadius: '0.5rem',
                              fontSize: '10px',
                              color: '#EEF6FF',
                            }}
                          />
                          <Area
                            type="monotone"
                            dataKey={leftChannel}
                            name={`${CHANNEL_META[leftChannel].title} (${CHANNEL_META[leftChannel].unit})`}
                            stroke={CHANNEL_META[leftChannel].color}
                            strokeWidth={2}
                            fill="url(#sgLeftGrad)"
                          />
                          {enableZoomBrush && (
                            <Brush dataKey="label" height={16} stroke="#13AAFF" fill="#020713" />
                          )}
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#153E63]/75 bg-[#040E1F]/80 p-2.5 lg:col-span-4">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#EEF6FF]">
                        <Zap className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
                        <span>{CHANNEL_META[rightChannel].title}</span>
                      </div>
                      <select
                        aria-label="Secondary telemetry chart channel"
                        value={rightChannel}
                        onChange={(e) => setRightChannel(e.target.value as TwinTelemetryChannel)}
                        className="rounded-md border border-[#153E63] bg-[#020713] px-1.5 py-0.5 text-[10px] text-[#C4B5FD]"
                      >
                        <option value="power">Power Consumption (W)</option>
                        <option value="current">Solar Current (A)</option>
                        <option value="batterySoc">Battery SoC (%)</option>
                      </select>
                    </div>
                    <div className={panelState === 'expanded' ? 'h-44 w-full' : 'h-28 w-full'}>
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={telemetryPoints}>
                          <defs>
                            <linearGradient id="sgRightGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={CHANNEL_META[rightChannel].color} stopOpacity={0.35} />
                              <stop offset="95%" stopColor={CHANNEL_META[rightChannel].color} stopOpacity={0.0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid stroke="#153E63" strokeOpacity={0.3} strokeDasharray="3 3" />
                          <XAxis dataKey="label" stroke="#91A9C1" tick={{ fontSize: 9 }} />
                          <YAxis domain={['auto', 'auto']} stroke="#91A9C1" tick={{ fontSize: 9 }} width={34} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#07182B',
                              borderColor: '#153E63',
                              borderRadius: '0.5rem',
                              fontSize: '10px',
                              color: '#EEF6FF',
                            }}
                          />
                          <Area
                            type="monotone"
                            dataKey={rightChannel}
                            name={`${CHANNEL_META[rightChannel].title} (${CHANNEL_META[rightChannel].unit})`}
                            stroke={CHANNEL_META[rightChannel].color}
                            strokeWidth={2}
                            fill="url(#sgRightGrad)"
                          />
                          {enableZoomBrush && (
                            <Brush dataKey="label" height={16} stroke="#A78BFA" fill="#020713" />
                          )}
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between rounded-xl border border-[#153E63]/75 bg-[#040E1F]/80 p-2.5 lg:col-span-4">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#EEF6FF]">
                        <Activity className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
                        <span>Component Events</span>
                      </span>
                      <DataClassificationBadge
                        classification={twinState.telemetry.classification}
                        compact
                      />
                    </div>

                    <div className="max-h-24 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
                      {twinState.eventHistory.slice(0, 4).map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => {
                            if (ev.componentId && ev.componentId !== 'unmapped') {
                              onSelectComponent(ev.componentId);
                            }
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#153E63]/55 bg-[#020713]/75 px-2.5 py-1.5 text-left hover:border-[#13AAFF]"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                ev.eventType === 'anomaly' ? 'bg-amber-400' : 'bg-emerald-400'
                              }`}
                            />
                            <span className="truncate text-[#EEF6FF]">{ev.summary}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-[#91A9C1]">
                            {ev.timestamp.slice(11, 16)} UTC
                          </span>
                        </button>
                      ))}
                    </div>

                    {latestPoint && (
                      <div className="mt-1.5 flex items-center justify-between border-t border-[#153E63]/45 pt-1 text-[10px] text-[#91A9C1]">
                        <span className="truncate">{twinState.telemetry.source}</span>
                        <span className="font-mono text-[#7AD6FF]">
                          {latestPoint[leftChannel]} {CHANNEL_META[leftChannel].unit} ·{' '}
                          {latestPoint[rightChannel]} {CHANNEL_META[rightChannel].unit}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'health' && twinState && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-2.5">
                  <p className="text-[10px] text-[#91A9C1]">Healthy (Verified Channels)</p>
                  <p className="font-mono text-lg font-bold text-emerald-300">
                    {twinState.healthSummary.healthyCount}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-2.5">
                  <p className="text-[10px] text-[#91A9C1]">Warning State</p>
                  <p className="font-mono text-lg font-bold text-amber-300">
                    {twinState.healthSummary.warningCount}
                  </p>
                </div>
                <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-2.5">
                  <p className="text-[10px] text-[#91A9C1]">Critical State</p>
                  <p className="font-mono text-lg font-bold text-rose-300">
                    {twinState.healthSummary.criticalCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-400/35 bg-slate-500/10 p-2.5">
                  <p className="text-[10px] text-[#91A9C1]">No Telemetry / Unknown</p>
                  <p className="font-mono text-lg font-bold text-slate-300">
                    {twinState.healthSummary.unknownOrMissingCount}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {twinState.components.map((comp) => (
                  <button
                    key={comp.id}
                    type="button"
                    onClick={() => onSelectComponent(comp.id)}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#153E63]/70 bg-[#040E1F]/80 px-3 py-2 text-left hover:border-[#13AAFF]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#EEF6FF]">{comp.name}</p>
                      <p className="truncate text-[10px] text-[#91A9C1]">{comp.subsystem}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="block font-mono text-[10px] text-[#7AD6FF]">
                        {comp.healthState}
                      </span>
                      <span className="block text-[9px] text-[#91A9C1]">
                        {comp.aiAssessment.confidence !== null
                          ? `${(comp.aiAssessment.confidence * 100).toFixed(0)}% conf`
                          : 'No assessment'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-[#91A9C1]">{twinState.healthSummary.note}</p>
            </div>
          )}

          {activeTab === 'anomalies' && (
            <div className="space-y-2 text-xs">
              {(twinState?.anomalies ?? []).length === 0 ? (
                <p className="py-6 text-center text-[#91A9C1]">
                  No anomalies recorded under the current telemetry state.
                </p>
              ) : (
                twinState?.anomalies.map((an) => (
                  <div
                    key={an.id}
                    className="rounded-xl border border-[#153E63]/75 bg-[#040E1F]/80 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            an.severity === 'Critical'
                              ? 'border-rose-400/45 bg-rose-500/15 text-rose-300'
                              : an.severity === 'Warning'
                                ? 'border-amber-400/45 bg-amber-500/15 text-amber-300'
                                : 'border-[#13AAFF]/45 bg-[#13AAFF]/15 text-[#7AD6FF]'
                          }`}
                        >
                          {an.severity}
                        </span>
                        <span className="font-semibold text-[#EEF6FF]">{an.title}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[10px] text-[#91A9C1]">
                          {an.timestamp.slice(0, 19).replace('T', ' ')} UTC
                        </span>
                        <DataClassificationBadge classification={an.aiClassification} compact />
                      </div>
                    </div>

                    <p className="mt-1.5 text-[11px] text-[#91A9C1]">{an.evidence}</p>
                    <p className="mt-1 text-[10px] text-[#7AD6FF]">{an.mappingExplanation}</p>

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {an.mappedComponentIds.length > 0 ? (
                        an.mappedComponentIds.map((compId) => (
                          <button
                            key={compId}
                            type="button"
                            onClick={() => onSelectComponent(compId)}
                            className="rounded-lg border border-[#13AAFF]/50 bg-[#07264D] px-2.5 py-1 text-[10px] font-semibold text-[#EEF6FF] hover:border-[#13AAFF]"
                          >
                            Highlight Mesh: {compId}
                          </button>
                        ))
                      ) : (
                        <span className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-[10px] text-amber-200">
                          Unmapped Anomaly — Affected Component Unavailable
                        </span>
                      )}

                      <Link
                        to={`/anomaly-detection?anomalyId=${an.id}${noradQuerySuffix}`}
                        className="rounded-lg border border-[#153E63] bg-[#020713] px-2.5 py-1 text-[10px] font-semibold text-[#7AD6FF] hover:border-[#13AAFF]"
                      >
                        Anomaly Detection →
                      </Link>
                      <Link
                        to={`/fault-diagnosis?anomalyId=${an.id}${
                          an.mappedComponentIds[0] ? `&component=${an.mappedComponentIds[0]}` : ''
                        }${noradQuerySuffix}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#153E63] bg-[#020713] px-2.5 py-1 text-[10px] font-semibold text-[#EEF6FF] hover:border-[#13AAFF]"
                      >
                        <Cpu className="h-3 w-3 text-[#13AAFF]" aria-hidden="true" />
                        <span>Fault Diagnosis →</span>
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'events' && (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              <div className="space-y-2 lg:col-span-7">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#EEF6FF]">
                  Component Selection & System Event Timeline
                </h4>
                <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1 text-xs">
                  {(twinState?.eventHistory ?? []).length === 0 ? (
                    <p className="py-4 text-center text-[#91A9C1]">
                      No component or telemetry events recorded yet.
                    </p>
                  ) : (
                    twinState?.eventHistory.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          if (ev.componentId && ev.componentId !== 'unmapped') {
                            onSelectComponent(ev.componentId);
                          }
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#153E63]/70 bg-[#040E1F]/80 px-3 py-2 text-left hover:border-[#13AAFF]"
                      >
                        <div className="min-w-0">
                          <span className="block truncate font-medium text-[#EEF6FF]">
                            {ev.summary}
                          </span>
                          <span className="text-[10px] text-[#7AD6FF]">
                            {ev.componentName} · {ev.eventType}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <DataClassificationBadge classification={ev.classification} compact />
                          <span className="font-mono text-[10px] text-[#91A9C1]">
                            {ev.timestamp.slice(11, 19)} UTC
                          </span>
                        </div>
                      </button>
                    ))
                  )}
                </div>

                {(twinState?.investigations ?? []).length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#7AD6FF]">
                      Engineering Investigation Notes
                    </h4>
                    <div className="max-h-28 space-y-1.5 overflow-y-auto pr-1 text-xs">
                      {twinState?.investigations.slice(0, 6).map((inv) => (
                        <div
                          key={inv.id}
                          className="rounded-xl border border-[#153E63]/70 bg-[#040E1F]/80 px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#EEF6FF]">
                              {inv.componentName} · {inv.status}
                            </span>
                            <span className="font-mono text-[10px] text-[#91A9C1]">
                              {inv.author} · {inv.createdAt.slice(0, 16).replace('T', ' ')} UTC
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-[#91A9C1]">{inv.note}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <form
                onSubmit={handleSubmit}
                className="space-y-2 rounded-xl border border-[#153E63]/75 bg-[#040E1F]/80 p-3 lg:col-span-5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#EEF6FF]">
                    Log Note ({selectedComponent?.name ?? 'Spacecraft'})
                  </span>
                  <select
                    aria-label="Investigation status"
                    value={noteStatus}
                    onChange={(e) =>
                      setNoteStatus(e.target.value as 'Open' | 'Investigating' | 'Resolved')
                    }
                    className="rounded-lg border border-[#153E63] bg-[#020713] px-2 py-0.5 text-[11px] text-[#EEF6FF]"
                  >
                    <option value="Open">Open</option>
                    <option value="Investigating">Investigating</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Document subsystem telemetry observation or fault hypothesis..."
                  className="w-full rounded-xl border border-[#153E63] bg-[#020713] p-2 text-xs text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
                />
                <button
                  type="submit"
                  disabled={savingNote || noteText.trim().length < 3}
                  className="sg-primary-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#EEF6FF] disabled:opacity-45"
                >
                  <Send className="h-3 w-3" aria-hidden="true" />
                  <span>{savingNote ? 'Saving...' : 'Save Engineering Note'}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
