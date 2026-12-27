import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Focus,
  Layers,
  PanelLeftClose,
  Search,
  X,
} from 'lucide-react';
import type {
  ComponentHealthDetail,
  HealthState,
  SpacecraftModelSummary,
  SubsystemCategory,
} from '../../types/digitalTwin';

interface SpacecraftExplorerSidebarProps {
  model: SpacecraftModelSummary;
  components: ComponentHealthDetail[];
  selectedComponentId: string | null;
  activeSubsystem: SubsystemCategory | null;
  hiddenIds: string[];
  isolatedId: string | null;
  subsystemFocusActive: boolean;
  onSelectComponent: (id: string | null) => void;
  onSelectSubsystem: (subsystem: SubsystemCategory) => void;
  onToggleHide: (id: string) => void;
  onToggleIsolate: (id: string) => void;
  onResetVisibility: () => void;
  onCollapse: () => void;
  isMobileDrawer?: boolean;
}

function getHealthDotClass(state: HealthState): string {
  if (state === 'Healthy') return 'bg-emerald-400';
  if (state === 'Warning') return 'bg-amber-400';
  if (state === 'Critical') return 'bg-rose-400';
  return 'bg-slate-400';
}

function getAggregateHealth(items: ComponentHealthDetail[]): HealthState {
  if (items.some((c) => c.healthState === 'Critical')) return 'Critical';
  if (items.some((c) => c.healthState === 'Warning')) return 'Warning';
  if (items.some((c) => c.healthState === 'Healthy')) return 'Healthy';
  if (items.some((c) => c.healthState === 'Unknown')) return 'Unknown';
  return 'No Telemetry Available';
}

export function SpacecraftExplorerSidebar({
  model,
  components,
  selectedComponentId,
  activeSubsystem,
  hiddenIds,
  isolatedId,
  subsystemFocusActive,
  onSelectComponent,
  onSelectSubsystem,
  onToggleHide,
  onToggleIsolate,
  onResetVisibility,
  onCollapse,
  isMobileDrawer = false,
}: SpacecraftExplorerSidebarProps) {
  const [search, setSearch] = useState('');
  const [expandedSubsystems, setExpandedSubsystems] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const sub of model.subsystems) {
      initial[sub] = true;
    }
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

  const setAllExpanded = (expanded: boolean) => {
    const next: Record<string, boolean> = {};
    for (const sub of model.subsystems) {
      next[sub] = expanded;
    }
    setExpandedSubsystems(next);
  };

  return (
    <aside
      aria-label="Spacecraft Explorer"
      className={`sg-glass-panel flex h-full flex-col overflow-hidden rounded-2xl p-3 ${
        isMobileDrawer ? 'w-full' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#153E63]/70 pb-2.5">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
          <div>
            <p className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#7AD6FF]">
              SPACECRAFT
            </p>
            <p className="text-[11px] font-semibold text-[#EEF6FF]">
              {model.subsystems.length} Subsystems · {components.length} Parts
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onCollapse}
          title={isMobileDrawer ? 'Close explorer drawer' : 'Collapse explorer'}
          aria-label={isMobileDrawer ? 'Close explorer drawer' : 'Collapse explorer'}
          className="rounded-lg border border-[#153E63] bg-[#061326] p-1 text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF]"
        >
          {isMobileDrawer ? (
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      <div className="mt-2.5 space-y-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#91A9C1]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search component or subsystem..."
            aria-label="Search spacecraft components"
            className="h-8 w-full rounded-xl border border-[#153E63] bg-[#061326] pl-8 pr-2.5 text-xs text-[#EEF6FF] placeholder-[#91A9C1]/65 outline-none focus:border-[#13AAFF]"
          />
        </div>

        <div className="flex items-center justify-between text-[10px] text-[#91A9C1]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAllExpanded(true)}
              className="hover:text-[#EEF6FF]"
            >
              Expand All
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setAllExpanded(false)}
              className="hover:text-[#EEF6FF]"
            >
              Collapse All
            </button>
          </div>

          {(hiddenIds.length > 0 || isolatedId || subsystemFocusActive) && (
            <button
              type="button"
              onClick={onResetVisibility}
              className="font-semibold text-[#13AAFF] hover:underline"
            >
              Show All
            </button>
          )}
        </div>
      </div>

      <div className="mt-2 flex-1 space-y-1.5 overflow-y-auto pr-1 text-xs">
        {groupedSubsystems.length === 0 ? (
          <div className="rounded-xl border border-[#153E63]/65 bg-[#061326]/70 p-4 text-center text-[11px] text-[#91A9C1]">
            No components match &ldquo;{search}&rdquo;.
          </div>
        ) : (
          groupedSubsystems.map(({ subsystem, items, aggregateHealth }) => {
            const isExpanded = expandedSubsystems[subsystem] ?? true;
            const isActiveSub = activeSubsystem === subsystem;

            return (
              <div
                key={subsystem}
                className={`rounded-xl border transition ${
                  isActiveSub && subsystemFocusActive
                    ? 'border-[#13AAFF]/65 bg-[#071D38]/75'
                    : 'border-[#153E63]/55 bg-[#041022]/70'
                }`}
              >
                <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => toggleSubsystem(subsystem)}
                    aria-expanded={isExpanded}
                    className="flex items-center gap-1.5 text-left text-[11px] font-semibold text-[#EEF6FF] hover:text-[#7AD6FF]"
                  >
                    {isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                    )}
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${getHealthDotClass(
                        aggregateHealth
                      )}`}
                      title={`Subsystem status: ${aggregateHealth}`}
                    />
                    <span className="truncate">{subsystem}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectSubsystem(subsystem)}
                    title={`Focus ${subsystem}`}
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase transition ${
                      isActiveSub && subsystemFocusActive
                        ? 'bg-[#13AAFF]/25 text-[#7AD6FF]'
                        : 'text-[#91A9C1] hover:bg-[#0B2240] hover:text-[#EEF6FF]'
                    }`}
                  >
                    Focus
                  </button>
                </div>

                {isExpanded && (
                  <ul className="space-y-0.5 border-t border-[#153E63]/45 px-1.5 py-1.5">
                    {items.map((comp) => {
                      const isSel = comp.id === selectedComponentId;
                      const isHidden = hiddenIds.includes(comp.id);
                      const isIso = isolatedId === comp.id;

                      return (
                        <li
                          key={comp.id}
                          className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1 transition ${
                            isSel
                              ? 'border border-[#13AAFF]/75 bg-[#0B2D58]/85 text-[#EEF6FF]'
                              : 'border border-transparent text-[#91A9C1] hover:bg-[#071B33] hover:text-[#EEF6FF]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectComponent(comp.id)}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${getHealthDotClass(
                                comp.healthState
                              )}`}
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
                              className={`rounded p-1 transition ${
                                isIso
                                  ? 'bg-[#13AAFF]/25 text-[#7AD6FF]'
                                  : 'text-[#91A9C1] hover:text-[#EEF6FF]'
                              }`}
                            >
                              <Focus className="h-3 w-3" aria-hidden="true" />
                            </button>

                            <button
                              type="button"
                              onClick={() => onToggleHide(comp.id)}
                              title={isHidden ? `Show ${comp.name}` : `Hide ${comp.name}`}
                              aria-label={isHidden ? `Show ${comp.name}` : `Hide ${comp.name}`}
                              className="rounded p-1 text-[#91A9C1] hover:text-[#EEF6FF]"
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
    </aside>
  );
}
