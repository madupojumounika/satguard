import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BatteryCharging,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  Cpu,
  Eye,
  EyeOff,
  Flame,
  Focus,
  MinusCircle,
  Radio,
  Satellite,
  Search,
  Sun,
  Thermometer,
  X,
  Zap,
} from 'lucide-react';
import type {
  ComponentHealthDetail,
  HealthState,
  SpacecraftModelSummary,
  StudioOperatingMode,
  SubsystemCategory,
} from '../../types/digitalTwin';

interface SpacecraftExplorerSidebarProps {
  model: SpacecraftModelSummary;
  components: ComponentHealthDetail[];
  selectedComponentId: string | null;
  activeSubsystem: SubsystemCategory | null;
  hiddenIds: string[];
  isolatedId: string | null;
  operatingMode: StudioOperatingMode;
  showLabels: boolean;
  explodeFactor: number;
  onSelectComponent: (id: string | null) => void;
  onSelectSubsystem: (subsystem: SubsystemCategory) => void;
  onToggleHide: (id: string) => void;
  onToggleIsolate: (id: string) => void;
  onResetVisibility: () => void;
  onToggleLabels: () => void;
  onChangeMode: (mode: StudioOperatingMode) => void;
  onChangeExplodeFactor: (value: number) => void;
  onCollapse: () => void;
  isMobileDrawer?: boolean;
}

const SUBSYSTEM_ICON: Record<SubsystemCategory, typeof Box> = {
  'Structure and Bus': Box,
  'Electrical Power System': Zap,
  'Solar Array System': Sun,
  'Battery System': BatteryCharging,
  'Communication System': Radio,
  'Antenna Assembly': Satellite,
  'Thermal Control System': Thermometer,
  'Attitude Determination and Control': Compass,
  'Onboard Computer': Cpu,
  Sensors: Eye,
  'Propulsion System': Flame,
};

function getAggregateHealth(items: ComponentHealthDetail[]): HealthState {
  if (items.some((c) => c.healthState === 'Critical')) return 'Critical';
  if (items.some((c) => c.healthState === 'Warning')) return 'Warning';
  if (items.some((c) => c.healthState === 'Healthy')) return 'Healthy';
  if (items.some((c) => c.healthState === 'Unknown')) return 'Unknown';
  return 'No Telemetry Available';
}

function renderStatusIcon(state: HealthState) {
  if (state === 'Healthy') {
    return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />;
  }
  if (state === 'Warning') {
    return <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />;
  }
  if (state === 'Critical') {
    return <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />;
  }
  return <MinusCircle className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />;
}

export function SpacecraftExplorerSidebar({
  model,
  components,
  selectedComponentId,
  activeSubsystem,
  hiddenIds,
  isolatedId,
  operatingMode,
  showLabels,
  explodeFactor,
  onSelectComponent,
  onSelectSubsystem,
  onToggleHide,
  onToggleIsolate,
  onResetVisibility,
  onToggleLabels,
  onChangeMode,
  onChangeExplodeFactor,
  onCollapse,
  isMobileDrawer = false,
}: SpacecraftExplorerSidebarProps) {
  const [search, setSearch] = useState('');
  const [rootExpanded, setRootExpanded] = useState(true);
  const [expandedSubsystems, setExpandedSubsystems] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    model.subsystems.forEach((sub, idx) => {
      initial[sub] = idx < 4;
    });
    return initial;
  });

  const groupedSubsystems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return model.subsystems
      .map((subsystem) => {
        const subComps = components.filter((c) => c.subsystem === subsystem);
        const filtered = !q
          ? subComps
          : subComps.filter(
              (c) =>
                c.name.toLowerCase().includes(q) ||
                c.subsystem.toLowerCase().includes(q) ||
                c.id.toLowerCase().includes(q)
            );
        return {
          subsystem,
          items: filtered,
          aggregateHealth: getAggregateHealth(subComps),
        };
      })
      .filter((group) => group.items.length > 0);
  }, [model.subsystems, components, search]);

  const toggleSubsystem = (subsystem: SubsystemCategory) => {
    setExpandedSubsystems((prev) => ({
      ...prev,
      [subsystem]: !(prev[subsystem] ?? true),
    }));
  };

  const wireframeActive = operatingMode === 'wireframe';
  const explodedActive = operatingMode === 'exploded' || explodeFactor > 0;

  return (
    <aside
      aria-label="Spacecraft Explorer"
      className={`sg-glass-panel flex h-full flex-col justify-between overflow-hidden rounded-2xl p-3 ${
        isMobileDrawer ? 'w-full' : ''
      }`}
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-[#153E63]/70 pb-2">
          <h2 className="font-display text-sm font-bold text-[#EEF6FF]">
            Spacecraft Explorer
          </h2>

          <div className="flex items-center gap-1">
            {(hiddenIds.length > 0 || isolatedId || operatingMode === 'subsystem') && (
              <button
                type="button"
                onClick={onResetVisibility}
                className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-[#13AAFF] hover:bg-[#071D38]"
              >
                Show All
              </button>
            )}
            <button
              type="button"
              onClick={onCollapse}
              title="Close Spacecraft Explorer"
              aria-label="Close Spacecraft Explorer"
              className="rounded-lg p-1 text-[#91A9C1] hover:bg-[#071D38] hover:text-[#EEF6FF]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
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
            placeholder="Search components..."
            aria-label="Search spacecraft components"
            className="h-8 w-full rounded-xl border border-[#153E63] bg-[#040E1F] pl-8 pr-2.5 text-xs text-[#EEF6FF] placeholder-[#91A9C1]/65 outline-none focus:border-[#13AAFF]"
          />
        </div>

        <div className="mt-2.5 flex-1 overflow-y-auto pr-1 text-xs">
          <button
            type="button"
            onClick={() => setRootExpanded((p) => !p)}
            aria-expanded={rootExpanded}
            className="flex w-full items-center gap-1.5 rounded-lg px-1.5 py-1 text-left text-xs font-bold text-[#EEF6FF] hover:bg-[#07182B]"
          >
            {rootExpanded ? (
              <ChevronDown className="h-3.5 w-3.5 text-[#91A9C1]" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-[#91A9C1]" aria-hidden="true" />
            )}
            <Box className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
            <span>Spacecraft</span>
          </button>

          {rootExpanded && (
            <div className="mt-1 space-y-1 pl-2">
              {groupedSubsystems.length === 0 ? (
                <div className="rounded-xl border border-[#153E63]/55 bg-[#040E1F]/70 p-3 text-center text-[11px] text-[#91A9C1]">
                  No components match &ldquo;{search}&rdquo;.
                </div>
              ) : (
                groupedSubsystems.map(({ subsystem, items, aggregateHealth }) => {
                  const isExpanded = search.trim().length > 0 || (expandedSubsystems[subsystem] ?? true);
                  const isSubActive =
                    operatingMode === 'subsystem' && activeSubsystem === subsystem;
                  const SubIcon = SUBSYSTEM_ICON[subsystem] ?? Box;

                  return (
                    <div key={subsystem} className="space-y-0.5">
                      <div
                        className={`flex items-center justify-between gap-1 rounded-lg px-1.5 py-1 transition ${
                          isSubActive
                            ? 'bg-[#07264D] text-[#EEF6FF]'
                            : 'hover:bg-[#06162B] text-[#DCE9F7]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSubsystem(subsystem)}
                          aria-expanded={isExpanded}
                          className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11px] font-semibold"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3 w-3 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="h-3 w-3 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                          )}
                          <SubIcon className="h-3.5 w-3.5 shrink-0 text-[#7AD6FF]" aria-hidden="true" />
                          <span className="truncate">{subsystem}</span>
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectSubsystem(subsystem)}
                            title={`Focus ${subsystem}`}
                            className={`rounded px-1 py-0.5 text-[9px] font-semibold opacity-70 transition hover:opacity-100 ${
                              isSubActive ? 'bg-[#13AAFF]/25 text-[#7AD6FF] opacity-100' : 'text-[#91A9C1]'
                            }`}
                          >
                            Focus
                          </button>
                          {renderStatusIcon(aggregateHealth)}
                        </div>
                      </div>

                      {isExpanded && (
                        <ul className="space-y-0.5 pl-4">
                          {items.map((comp) => {
                            const isSel = comp.id === selectedComponentId;
                            const isHidden = hiddenIds.includes(comp.id);
                            const isIso = isolatedId === comp.id;

                            return (
                              <li
                                key={comp.id}
                                className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1 transition ${
                                  isSel
                                    ? 'bg-[#0755DB] text-[#EEF6FF] shadow-[0_0_12px_rgba(19,170,255,0.28)]'
                                    : 'text-[#91A9C1] hover:bg-[#071B33] hover:text-[#EEF6FF]'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => onSelectComponent(comp.id)}
                                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                                >
                                  <Box
                                    className={`h-3 w-3 shrink-0 ${
                                      isSel ? 'text-[#EEF6FF]' : 'text-[#7AD6FF]/75'
                                    }`}
                                    aria-hidden="true"
                                  />
                                  <span className="truncate text-[11px] font-medium">
                                    {comp.name}
                                  </span>
                                </button>

                                <div className="flex shrink-0 items-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => onToggleIsolate(comp.id)}
                                    title={isIso ? 'Exit isolation' : `Isolate ${comp.name}`}
                                    aria-label={isIso ? 'Exit isolation' : `Isolate ${comp.name}`}
                                    className={`rounded p-0.5 transition ${
                                      isIso
                                        ? 'bg-white/20 text-white'
                                        : 'opacity-70 hover:opacity-100'
                                    }`}
                                  >
                                    <Focus className="h-3 w-3" aria-hidden="true" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => onToggleHide(comp.id)}
                                    title={isHidden ? `Show ${comp.name}` : `Hide ${comp.name}`}
                                    aria-label={isHidden ? `Show ${comp.name}` : `Hide ${comp.name}`}
                                    className="rounded p-0.5 opacity-70 hover:opacity-100"
                                  >
                                    {isHidden ? (
                                      <EyeOff className="h-3 w-3 text-rose-300" aria-hidden="true" />
                                    ) : (
                                      <Eye className="h-3 w-3" aria-hidden="true" />
                                    )}
                                  </button>
                                </div>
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
          )}
        </div>
      </div>

      <div className="mt-2.5 space-y-2 border-t border-[#153E63]/70 pt-2.5">
        <p className="text-[11px] font-bold text-[#EEF6FF]">View Options</p>

        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#91A9C1]">Show Labels</span>
          <button
            type="button"
            role="switch"
            aria-checked={showLabels}
            aria-label="Show Labels"
            onClick={onToggleLabels}
            className={`relative h-5 w-9 rounded-full transition-colors ${
              showLabels ? 'bg-[#13AAFF]' : 'bg-[#153E63]'
            }`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                showLabels ? 'left-[18px]' : 'left-0.5'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#91A9C1]">Wireframe Mode</span>
          <button
            type="button"
            role="switch"
            aria-checked={wireframeActive}
            aria-label="Wireframe Mode"
            onClick={() => onChangeMode(wireframeActive ? 'standard' : 'wireframe')}
            className={`relative h-5 w-9 rounded-full transition-colors ${
              wireframeActive ? 'bg-[#13AAFF]' : 'bg-[#153E63]'
            }`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                wireframeActive ? 'left-[18px]' : 'left-0.5'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#91A9C1]">Exploded View</span>
          <button
            type="button"
            role="switch"
            aria-checked={explodedActive}
            aria-label="Exploded View"
            onClick={() => {
              if (explodedActive) {
                onChangeExplodeFactor(0);
                onChangeMode('standard');
              } else {
                onChangeExplodeFactor(0.75);
                onChangeMode('exploded');
              }
            }}
            className={`relative h-5 w-9 rounded-full transition-colors ${
              explodedActive ? 'bg-[#13AAFF]' : 'bg-[#153E63]'
            }`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                explodedActive ? 'left-[18px]' : 'left-0.5'
              }`}
            />
          </button>
        </div>

        {explodedActive && (
          <div className="pt-0.5">
            <div className="mb-1 flex justify-between text-[10px] text-[#91A9C1]">
              <span>Separation</span>
              <span className="font-mono text-[#7AD6FF]">
                {Math.round(Math.max(explodeFactor, 0.7) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={Math.max(0.1, explodeFactor)}
              onChange={(e) => onChangeExplodeFactor(Number(e.target.value))}
              aria-label="Exploded separation distance"
              className="w-full accent-[#13AAFF]"
            />
          </div>
        )}
      </div>
    </aside>
  );
}
