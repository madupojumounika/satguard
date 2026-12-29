import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Cpu,
  HelpCircle,
  Layers,
  Maximize2,
  Minimize2,
  PanelLeftOpen,
  PanelRightOpen,
  RotateCcw,
  X,
} from 'lucide-react';
import { DataClassificationBadge } from '../components/dashboard/DataClassificationBadge';
import { ComponentInspectorSidebar } from '../components/digital-twin/ComponentInspectorSidebar';
import { DigitalTwinViewport } from '../components/digital-twin/DigitalTwinViewport';
import { EngineeringTelemetryPanel } from '../components/digital-twin/EngineeringTelemetryPanel';
import { SpacecraftExplorerSidebar } from '../components/digital-twin/SpacecraftExplorerSidebar';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { digitalTwinService } from '../services/digitalTwinService';
import { missionService } from '../services/missionService';
import { orbitalService } from '../services/orbitalService';
import type {
  DigitalTwinStateResponse,
  SpacecraftModelSummary,
  StudioOperatingMode,
  SubsystemCategory,
  TwinEventRecord,
  TwinTimeRange,
} from '../types/digitalTwin';
import type { MissionAlert, PropagatedSatellite } from '../types/mission';

export function DigitalTwinPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const noradParam = Number(searchParams.get('noradId'));
  const targetNoradId = Number.isInteger(noradParam) && noradParam > 0 ? noradParam : null;
  const queryComponent = searchParams.get('component');
  const queryAnomaly = searchParams.get('anomalyId');

  const studioRef = useRef<HTMLDivElement>(null);

  const [models, setModels] = useState<SpacecraftModelSummary[]>([]);
  const [selectedModelId, setSelectedModelId] = useState('illustrative-leo-bus');
  const [scenario, setScenario] = useState<'benchmark' | 'no-telemetry'>('benchmark');
  const [timeRange, setTimeRange] = useState<TwinTimeRange>('60m');
  const [twinState, setTwinState] = useState<DigitalTwinStateResponse | null>(null);
  const [attachedSatellite, setAttachedSatellite] = useState<PropagatedSatellite | null>(null);
  const [alerts, setAlerts] = useState<MissionAlert[]>([]);

  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(
    queryComponent || null
  );
  const [activeSubsystem, setActiveSubsystem] = useState<SubsystemCategory | null>(null);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [isolatedId, setIsolatedId] = useState<string | null>(null);
  const [operatingMode, setOperatingMode] = useState<StudioOperatingMode>('standard');
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [showLabels, setShowLabels] = useState(false);
  const [highlightAnomalies] = useState(true);
  const [resetSignal, setResetSignal] = useState(0);

  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [mobileExplorerOpen, setMobileExplorerOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [isWorkspaceFullscreen, setIsWorkspaceFullscreen] = useState(false);

  const [globalSearch, setGlobalSearch] = useState('');
  const [localEvents, setLocalEvents] = useState<TwinEventRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  const loadStudio = useCallback(
    async (modelId = selectedModelId, scen = scenario, rng = timeRange) => {
      setIsLoading(true);
      setApiError(null);
      try {
        const [modelsRes, alertsRes, catalogRes] = await Promise.all([
          digitalTwinService.getModels(),
          missionService.getAlerts().catch(() => ({ alerts: [] as MissionAlert[] })),
          targetNoradId
            ? orbitalService.getCatalog().catch(() => null)
            : Promise.resolve(null),
        ]);

        setModels(modelsRes.models);
        setAlerts(alertsRes.alerts);

        let attachedSat: PropagatedSatellite | null = null;
        if (targetNoradId && catalogRes) {
          attachedSat =
            catalogRes.satellites.find((s) => s.noradId === targetNoradId) ?? null;
        }
        setAttachedSatellite(attachedSat);

        const stateRes = await digitalTwinService.getState({
          modelId,
          scenario: scen,
          range: rng,
          satellite: attachedSat?.name,
        });
        setTwinState(stateRes);

        if (queryAnomaly && !queryComponent) {
          const anomMatch = stateRes.anomalies.find((a) => a.id === queryAnomaly);
          if (anomMatch?.mappedComponentIds[0]) {
            setSelectedComponentId(anomMatch.mappedComponentIds[0]);
          }
        } else {
          setSelectedComponentId((prev) =>
            prev && !stateRes.components.some((c) => c.id === prev) ? null : prev
          );
        }
      } catch (err) {
        setApiError(
          err instanceof Error ? err.message : 'Unable to load Digital Twin studio.'
        );
      } finally {
        setIsLoading(false);
      }
    },
    [selectedModelId, scenario, timeRange, targetNoradId, queryAnomaly, queryComponent]
  );

  useEffect(() => {
    void loadStudio(selectedModelId, scenario, timeRange);
  }, [loadStudio, selectedModelId, scenario, timeRange]);

  useEffect(() => {
    const onFs = () => {
      setIsWorkspaceFullscreen(document.fullscreenElement === studioRef.current);
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const recordLocalEvent = useCallback(
    (
      componentId: string,
      componentName: string,
      eventType: TwinEventRecord['eventType'],
      summary: string
    ) => {
      setLocalEvents((prev) => [
        {
          id: `local-${Date.now()}-${Math.random()}`,
          timestamp: new Date().toISOString(),
          componentId,
          componentName,
          eventType,
          summary,
          classification: 'DERIVED_DATA',
        },
        ...prev.slice(0, 29),
      ]);
    },
    []
  );

  const components = twinState?.components ?? [];
  const selectedComponent = useMemo(
    () =>
      selectedComponentId
        ? components.find((c) => c.id === selectedComponentId) ?? null
        : null,
    [components, selectedComponentId]
  );

  const mergedTwinState = useMemo(() => {
    if (!twinState) return null;
    return {
      ...twinState,
      eventHistory: [...localEvents, ...twinState.eventHistory],
    };
  }, [twinState, localEvents]);

  const handleSelectComponent = useCallback(
    (id: string | null) => {
      setSelectedComponentId(id);
      if (id) {
        const comp = components.find((c) => c.id === id);
        if (comp) {
          setActiveSubsystem(comp.subsystem);
          recordLocalEvent(
            comp.id,
            comp.name,
            'selection',
            `Selected ${comp.name} (${comp.subsystem}).`
          );
        }
        if (window.innerWidth < 1280) {
          setMobileInspectorOpen(true);
        }
      }
    },
    [components, recordLocalEvent]
  );

  const handleSelectSubsystem = useCallback(
    (subsystem: SubsystemCategory) => {
      setActiveSubsystem(subsystem);
      setOperatingMode('subsystem');
      const firstComp = components.find((c) => c.subsystem === subsystem);
      if (firstComp) {
        setSelectedComponentId(firstComp.id);
      }
      recordLocalEvent(
        firstComp?.id ?? 'bus',
        subsystem,
        'mode-change',
        `Entered Subsystem View focused on ${subsystem}.`
      );
    },
    [components, recordLocalEvent]
  );

  const handleChangeMode = useCallback(
    (mode: StudioOperatingMode) => {
      setOperatingMode(mode);
      if (mode === 'exploded') {
        setExplodeFactor((prev) => (prev < 0.2 ? 0.75 : prev));
      } else if (mode === 'standard') {
        setExplodeFactor(0);
        setIsolatedId(null);
      } else if (mode === 'isolation') {
        const targetId = selectedComponentId ?? components[0]?.id ?? null;
        if (targetId) {
          setSelectedComponentId(targetId);
          setIsolatedId(targetId);
        }
      }
      if (mode !== 'isolation') {
        setIsolatedId(null);
      }
      recordLocalEvent(
        selectedComponentId ?? 'bus',
        selectedComponent?.name ?? 'Spacecraft Assembly',
        'mode-change',
        `Switched 3D operating mode to ${mode}.`
      );
    },
    [selectedComponentId, selectedComponent, components, recordLocalEvent]
  );

  const handleToggleIsolate = useCallback((id: string) => {
    setIsolatedId((prev) => {
      const next = prev === id ? null : id;
      setOperatingMode(next ? 'isolation' : 'standard');
      return next;
    });
    setSelectedComponentId(id);
  }, []);

  const handleToggleHide = useCallback((id: string) => {
    setHiddenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const handleResetWorkspace = useCallback(() => {
    setHiddenIds([]);
    setIsolatedId(null);
    setOperatingMode('standard');
    setExplodeFactor(0);
    setActiveSubsystem(null);
    setResetSignal((n) => n + 1);
    recordLocalEvent(
      'bus',
      'Spacecraft Digital Twin Studio',
      'mode-change',
      'Reset 3D viewport camera, isolation, and exploded transforms.'
    );
  }, [recordLocalEvent]);

  const toggleWorkspaceFullscreen = async () => {
    try {
      if (!document.fullscreenElement && studioRef.current) {
        await studioRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      setIsWorkspaceFullscreen(false);
    }
  };

  const handleSaveInvestigation = async (payload: {
    componentId: string;
    componentName: string;
    anomalyId?: string;
    status: 'Open' | 'Investigating' | 'Resolved';
    note: string;
  }) => {
    const res = await digitalTwinService.createInvestigation(payload);
    setTwinState((prev) =>
      prev
        ? { ...prev, investigations: [res.investigation, ...prev.investigations] }
        : prev
    );
    recordLocalEvent(
      payload.componentId,
      payload.componentName,
      'selection',
      `Saved ${payload.status} investigation note.`
    );
  };

  const noradQuerySuffix = attachedSatellite ? `&noradId=${attachedSatellite.noradId}` : '';
  const activeModel = twinState?.model ?? models[0] ?? null;

  return (
    <DashboardLayout
      searchQuery={globalSearch}
      onSearchChange={setGlobalSearch}
      connectionStatus={apiError ? 'error' : isLoading ? 'loading' : 'connected'}
      lastUpdated={twinState?.generatedAt}
      onRefresh={() => void loadStudio(selectedModelId, scenario, timeRange)}
      isRefreshing={isLoading}
      alerts={alerts}
    >
      <div
        ref={studioRef}
        className="mx-auto flex max-w-[1600px] flex-col gap-2.5 bg-[#020713]"
      >
        {apiError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-2xl border border-rose-400/45 bg-rose-500/10 px-4 py-2 text-xs text-rose-200"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-rose-400" aria-hidden="true" />
              {apiError}
            </span>
            <button
              type="button"
              onClick={() => void loadStudio(selectedModelId, scenario, timeRange)}
              className="rounded-lg border border-rose-400/45 bg-rose-500/20 px-3 py-1 font-semibold"
            >
              Retry
            </button>
          </div>
        )}

        <header className="sg-glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-3.5 py-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/mission-control')}
              title="Back to Mission Control"
              aria-label="Back to Mission Control"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#153E63] bg-[#040E1F] text-[#91A9C1] transition hover:border-[#13AAFF] hover:text-[#EEF6FF]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <div>
              <h1 className="font-display text-base font-bold tracking-tight text-[#EEF6FF] sm:text-lg">
                Spacecraft Digital Twin Studio
              </h1>
              <p className="text-[11px] text-[#91A9C1]">
                Interactive 3D engineering environment for spacecraft systems analysis
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setModelModalOpen(true)}
            className="flex flex-wrap items-center gap-2.5 rounded-xl border border-[#153E63]/80 bg-[#040E1F]/90 px-3 py-1.5 text-[11px] transition hover:border-[#13AAFF]"
          >
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="text-[#91A9C1]">Model:</span>
              <span className="font-semibold text-[#EEF6FF]">
                {attachedSatellite
                  ? `${attachedSatellite.name} (Ref v${activeModel?.version ?? '2.1'})`
                  : `${activeModel?.shortLabel ?? 'Reference Satellite'} v${activeModel?.version ?? '2.1'}`}
              </span>
            </span>

            <span className="hidden text-[#153E63] sm:inline">|</span>

            <span className="flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  scenario === 'benchmark' ? 'bg-amber-400' : 'bg-rose-400'
                }`}
              />
              <span className="text-[#91A9C1]">Data:</span>
              <DataClassificationBadge
                classification={twinState?.classification ?? 'SIMULATED_DATA'}
                compact
              />
            </span>

            {twinState?.generatedAt && (
              <>
                <span className="hidden text-[#153E63] md:inline">|</span>
                <span className="hidden font-mono text-[10px] text-[#91A9C1] md:inline">
                  Updated: {twinState.generatedAt.slice(0, 16).replace('T', ' ')} UTC
                </span>
              </>
            )}
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setScenario((prev) =>
                  prev === 'benchmark' ? 'no-telemetry' : 'benchmark'
                )
              }
              className={`rounded-xl border px-2.5 py-1.5 text-[10px] font-semibold transition ${
                scenario === 'no-telemetry'
                  ? 'border-rose-400/50 bg-rose-500/15 text-rose-200'
                  : 'border-[#153E63] bg-[#040E1F] text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF]'
              }`}
            >
              {scenario === 'benchmark' ? 'Test No Telemetry' : 'Restore Stream'}
            </button>

            <button
              type="button"
              onClick={handleResetWorkspace}
              title="Reset workspace"
              aria-label="Reset workspace"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#153E63] bg-[#040E1F] px-2.5 py-1.5 text-[11px] font-semibold text-[#EEF6FF] hover:border-[#13AAFF]"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#7AD6FF]" aria-hidden="true" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={toggleWorkspaceFullscreen}
              title="Fullscreen Studio"
              aria-label="Fullscreen Studio"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#153E63] bg-[#040E1F] px-2.5 py-1.5 text-[11px] font-semibold text-[#EEF6FF] hover:border-[#13AAFF]"
            >
              {isWorkspaceFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Fullscreen</span>
            </button>

            <button
              type="button"
              onClick={() => setHelpModalOpen(true)}
              title="Studio help and data provenance"
              aria-label="Studio help and data provenance"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#153E63] bg-[#040E1F] text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF]"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="flex items-center justify-between gap-2 xl:hidden">
          <button
            type="button"
            onClick={() => setMobileExplorerOpen(true)}
            className="sg-secondary-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#EEF6FF]"
          >
            <Layers className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
            <span>Spacecraft Explorer</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileInspectorOpen(true)}
            className="sg-secondary-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#EEF6FF]"
          >
            <Cpu className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
            <span>
              {selectedComponent ? `Inspect: ${selectedComponent.name}` : 'Component Details'}
            </span>
          </button>
        </div>

        <div className="relative flex min-h-[500px] flex-1 gap-3 lg:min-h-[540px]">
          {!leftCollapsed ? (
            <div className="hidden w-[285px] shrink-0 xl:block">
              {activeModel && (
                <SpacecraftExplorerSidebar
                  model={activeModel}
                  components={components}
                  selectedComponentId={selectedComponentId}
                  activeSubsystem={activeSubsystem}
                  hiddenIds={hiddenIds}
                  isolatedId={isolatedId}
                  operatingMode={operatingMode}
                  showLabels={showLabels}
                  explodeFactor={explodeFactor}
                  onSelectComponent={handleSelectComponent}
                  onSelectSubsystem={handleSelectSubsystem}
                  onToggleHide={handleToggleHide}
                  onToggleIsolate={handleToggleIsolate}
                  onResetVisibility={() => {
                    setHiddenIds([]);
                    setIsolatedId(null);
                    setActiveSubsystem(null);
                    if (operatingMode === 'isolation' || operatingMode === 'subsystem') {
                      setOperatingMode('standard');
                    }
                  }}
                  onToggleLabels={() => setShowLabels((p) => !p)}
                  onChangeMode={handleChangeMode}
                  onChangeExplodeFactor={setExplodeFactor}
                  onCollapse={() => setLeftCollapsed(true)}
                />
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setLeftCollapsed(false)}
              title="Expand Spacecraft Explorer"
              aria-label="Expand Spacecraft Explorer"
              className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#153E63] bg-[#040E1F] text-[#7AD6FF] hover:border-[#13AAFF] xl:flex"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          <div className="min-w-0 flex-1">
            {activeModel ? (
              <DigitalTwinViewport
                model={activeModel}
                components={components}
                selectedComponentId={selectedComponentId}
                activeSubsystem={activeSubsystem}
                hiddenIds={hiddenIds}
                isolatedId={isolatedId}
                operatingMode={operatingMode}
                explodeFactor={explodeFactor}
                showLabels={showLabels}
                highlightAnomalies={highlightAnomalies}
                resetSignal={resetSignal}
                onSelectComponent={handleSelectComponent}
                onChangeMode={handleChangeMode}
                onResetWorkspace={handleResetWorkspace}
              />
            ) : (
              <div className="sg-glass-panel flex h-[500px] items-center justify-center rounded-2xl text-xs text-[#91A9C1]">
                {isLoading ? 'Loading spacecraft digital twin definition...' : 'Model unavailable.'}
              </div>
            )}
          </div>

          {!rightCollapsed ? (
            <div className="hidden w-[335px] shrink-0 xl:block">
              <ComponentInspectorSidebar
                selectedComponent={selectedComponent}
                anomalies={twinState?.anomalies ?? []}
                noradQuerySuffix={noradQuerySuffix}
                onSelectComponent={handleSelectComponent}
                onCollapse={() => setRightCollapsed(true)}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setRightCollapsed(false)}
              title="Expand Component Details"
              aria-label="Expand Component Details"
              className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#153E63] bg-[#040E1F] text-[#7AD6FF] hover:border-[#13AAFF] xl:flex"
            >
              <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <EngineeringTelemetryPanel
          twinState={mergedTwinState}
          selectedComponent={selectedComponent}
          timeRange={timeRange}
          onChangeTimeRange={setTimeRange}
          onSelectComponent={handleSelectComponent}
          onRefresh={() => void loadStudio(selectedModelId, scenario, timeRange)}
          onSaveInvestigation={handleSaveInvestigation}
          noradQuerySuffix={noradQuerySuffix}
        />

        {mobileExplorerOpen && activeModel && (
          <div className="fixed inset-0 z-50 flex bg-black/70 backdrop-blur-sm xl:hidden">
            <div className="h-full w-80 max-w-[90vw] p-3">
              <SpacecraftExplorerSidebar
                model={activeModel}
                components={components}
                selectedComponentId={selectedComponentId}
                activeSubsystem={activeSubsystem}
                hiddenIds={hiddenIds}
                isolatedId={isolatedId}
                operatingMode={operatingMode}
                showLabels={showLabels}
                explodeFactor={explodeFactor}
                onSelectComponent={(id) => {
                  handleSelectComponent(id);
                  setMobileExplorerOpen(false);
                }}
                onSelectSubsystem={(sub) => {
                  handleSelectSubsystem(sub);
                  setMobileExplorerOpen(false);
                }}
                onToggleHide={handleToggleHide}
                onToggleIsolate={handleToggleIsolate}
                onResetVisibility={() => {
                  setHiddenIds([]);
                  setIsolatedId(null);
                  setActiveSubsystem(null);
                  setOperatingMode('standard');
                }}
                onToggleLabels={() => setShowLabels((p) => !p)}
                onChangeMode={handleChangeMode}
                onChangeExplodeFactor={setExplodeFactor}
                onCollapse={() => setMobileExplorerOpen(false)}
                isMobileDrawer
              />
            </div>
          </div>
        )}

        {mobileInspectorOpen && (
          <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm xl:hidden">
            <div className="h-full w-80 max-w-[92vw] p-3">
              <ComponentInspectorSidebar
                selectedComponent={selectedComponent}
                anomalies={twinState?.anomalies ?? []}
                noradQuerySuffix={noradQuerySuffix}
                onSelectComponent={handleSelectComponent}
                onCollapse={() => setMobileInspectorOpen(false)}
                isMobileDrawer
              />
            </div>
          </div>
        )}

        {modelModalOpen && activeModel && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Spacecraft Model Management"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <div className="sg-glass-panel w-full max-w-2xl rounded-2xl border border-[#153E63] p-5 text-xs">
              <div className="flex items-center justify-between border-b border-[#153E63]/70 pb-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#EEF6FF]">
                    Spacecraft Model Management
                  </h2>
                  <p className="text-[11px] text-[#7AD6FF]">
                    Illustrative Reference Spacecraft — Not a Mission-Specific Digital Twin.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModelModalOpen(false)}
                  aria-label="Close model management"
                  className="rounded-lg border border-[#153E63] p-1.5 text-[#91A9C1] hover:text-[#EEF6FF]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="modal-model-select"
                    className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#91A9C1]"
                  >
                    Select Reference Architecture
                  </label>
                  <select
                    id="modal-model-select"
                    value={selectedModelId}
                    onChange={(e) => {
                      setSelectedModelId(e.target.value);
                      setSelectedComponentId(null);
                    }}
                    className="h-9 w-full rounded-xl border border-[#153E63] bg-[#040E1F] px-3 text-xs text-[#EEF6FF]"
                  >
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} (v{m.version})
                      </option>
                    ))}
                  </select>
                </div>

                <dl className="grid grid-cols-1 gap-2 rounded-xl border border-[#153E63]/70 bg-[#040E1F]/85 p-3 sm:grid-cols-2">
                  <div>
                    <dt className="text-[10px] text-[#91A9C1]">Model Name</dt>
                    <dd className="font-semibold text-[#EEF6FF]">{activeModel.name}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-[#91A9C1]">Model Version & Format</dt>
                    <dd className="font-mono text-[#7AD6FF]">
                      v{activeModel.version} · {activeModel.format}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-[#91A9C1]">Asset Source</dt>
                    <dd className="text-[#EEF6FF]">{activeModel.source}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-[#91A9C1]">Hierarchy Count</dt>
                    <dd className="font-mono text-[#EEF6FF]">
                      {activeModel.subsystems.length} Subsystems · {activeModel.componentCount}{' '}
                      Components
                    </dd>
                  </div>
                </dl>

                <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3">
                  <p className="font-semibold text-amber-200">Documented Model Limitations</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-[#EEF6FF]">
                    {activeModel.limitations.map((lim) => (
                      <li key={lim}>{lim}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {helpModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Digital Twin Studio Help"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <div className="sg-glass-panel w-full max-w-lg rounded-2xl border border-[#153E63] p-5 text-xs">
              <div className="flex items-center justify-between border-b border-[#153E63]/70 pb-3">
                <h2 className="font-display text-base font-bold text-[#EEF6FF]">
                  Digital Twin Engineering Controls & Provenance
                </h2>
                <button
                  type="button"
                  onClick={() => setHelpModalOpen(false)}
                  aria-label="Close help dialog"
                  className="rounded-lg border border-[#153E63] p-1.5 text-[#91A9C1] hover:text-[#EEF6FF]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <ul className="mt-3 space-y-2 text-[11px] text-[#91A9C1]">
                <li>
                  <strong className="text-[#EEF6FF]">3D Navigation:</strong> Hover over any component to reveal its label; click to open Component Details; click empty space or the Earth horizon to clear selection.
                </li>
                <li>
                  <strong className="text-[#EEF6FF]">View Options:</strong> Use the left Explorer toggles for Show Labels, Wireframe Mode, Exploded View, Isolate, Hide, or Subsystem Focus.
                </li>
                <li>
                  <strong className="text-[#EEF6FF]">Honest Telemetry & Health:</strong> Unmapped assemblies report <em>No Telemetry Available</em> and display N/A on the health gauge.
                </li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
