import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Box,
  ExternalLink,
  Focus,
  Grid,
  HelpCircle,
  Layers,
} from 'lucide-react';
import { DigitalTwinViewport } from '../digital-twin/DigitalTwinViewport';
import type { FaultComponentRelationship } from '../../types/faultDiagnosis';
import type {
  ComponentHealthDetail,
  SpacecraftModelSummary,
  StudioOperatingMode,
} from '../../types/digitalTwin';

interface FaultTwinViewportPanelProps {
  model: SpacecraftModelSummary | null;
  components: ComponentHealthDetail[];
  relationship: FaultComponentRelationship | null;
  anomalyId: string | null;
  datasetId: string;
}

export function FaultTwinViewportPanel({
  model,
  components,
  relationship,
  anomalyId,
  datasetId,
}: FaultTwinViewportPanelProps) {
  const [operatingMode, setOperatingMode] = useState<StudioOperatingMode>('standard');
  const [resetSignal, setResetSignal] = useState(0);
  const [selectedOverrideId, setSelectedOverrideId] = useState<string | null>(null);

  const highlightedId =
    selectedOverrideId ??
    (relationship?.mapped ? relationship.componentId : null);

  const enrichedComponents = components.map((comp) => {
    if (relationship?.mapped && comp.id === relationship.componentId) {
      return {
        ...comp,
        healthState: 'Critical' as const,
      };
    }
    return comp;
  });

  const handleMode = (mode: StudioOperatingMode) => {
    setOperatingMode((prev) => (prev === mode ? 'standard' : mode));
  };

  return (
    <section className="flex flex-col rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-3.5 backdrop-blur-md">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setOperatingMode('standard')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-medium transition ${
              operatingMode === 'standard'
                ? 'bg-[#13AAFF] text-[#031024] font-semibold'
                : 'border border-[#153E63] bg-[#040E1F]/80 text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            <Box className="h-3.5 w-3.5" aria-hidden="true" />
            <span>3D View</span>
          </button>
          <button
            type="button"
            onClick={() => handleMode('exploded')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-medium transition ${
              operatingMode === 'exploded'
                ? 'bg-[#13AAFF] text-[#031024] font-semibold'
                : 'border border-[#153E63] bg-[#040E1F]/80 text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Exploded</span>
          </button>
          <button
            type="button"
            onClick={() => handleMode('wireframe')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-medium transition ${
              operatingMode === 'wireframe'
                ? 'bg-[#13AAFF] text-[#031024] font-semibold'
                : 'border border-[#153E63] bg-[#040E1F]/80 text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            <Grid className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Wireframe</span>
          </button>
          <button
            type="button"
            disabled={!highlightedId}
            onClick={() => handleMode('isolation')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-medium transition disabled:opacity-40 ${
              operatingMode === 'isolation'
                ? 'bg-[#13AAFF] text-[#031024] font-semibold'
                : 'border border-[#153E63] bg-[#040E1F]/80 text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            <Focus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Isolate</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {relationship && (
            <span
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-medium ${
                relationship.mapped
                  ? relationship.status === 'verified_mapping'
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-purple-400/40 bg-purple-500/15 text-purple-200'
                  : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
              }`}
            >
              {relationship.mapped ? (
                <AlertTriangle className="h-3 w-3 text-rose-300" aria-hidden="true" />
              ) : (
                <HelpCircle className="h-3 w-3 text-amber-300" aria-hidden="true" />
              )}
              <span>
                {relationship.mapped
                  ? `${relationship.status === 'verified_mapping' ? 'Verified' : 'AI-Inferred'}: ${relationship.componentName}`
                  : 'Unknown Component Relationship'}
              </span>
            </span>
          )}

          {relationship?.mapped && relationship.componentId && (
            <Link
              to={`/digital-twin?component=${encodeURIComponent(
                relationship.componentId
              )}&anomalyId=${encodeURIComponent(anomalyId ?? '')}&datasetId=${encodeURIComponent(datasetId)}`}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7AD6FF] hover:underline"
            >
              <span>3D Studio</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      <div className="relative h-[340px] w-full overflow-hidden rounded-xl border border-[#153E63]/80 bg-[#020713]">
        {model ? (
          <DigitalTwinViewport
            model={model}
            components={enrichedComponents}
            selectedComponentId={highlightedId}
            activeSubsystem={null}
            hiddenIds={[]}
            isolatedId={operatingMode === 'isolation' ? highlightedId : null}
            operatingMode={operatingMode}
            explodeFactor={operatingMode === 'exploded' ? 0.85 : 0}
            showLabels={Boolean(highlightedId)}
            highlightAnomalies={Boolean(relationship?.mapped)}
            resetSignal={resetSignal}
            onSelectComponent={(id) => setSelectedOverrideId(id)}
            onChangeMode={setOperatingMode}
            onResetWorkspace={() => {
              setSelectedOverrideId(null);
              setOperatingMode('standard');
              setResetSignal((n) => n + 1);
            }}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-[#91A9C1]">
            Loading spacecraft reference digital twin...
          </div>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#91A9C1]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Verified Nominal
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            Unknown / Unmapped
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            Anomaly Impact (Mapped)
          </span>
        </div>

        <span className="font-mono text-[10px] text-[#7AD6FF]">
          {model?.isIllustrative
            ? 'Illustrative Reference Spacecraft Architecture'
            : model?.name}
        </span>
      </div>
    </section>
  );
}
