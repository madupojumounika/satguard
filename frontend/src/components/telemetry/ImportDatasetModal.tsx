import { useState } from 'react';
import { Upload, X } from 'lucide-react';
import type { DataClassification } from '../../types/mission';

interface ImportDatasetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (payload: {
    datasetId?: string;
    name: string;
    schemaType: 'opssat' | 'esa' | 'generic';
    classification: Extract<
      DataClassification,
      'HISTORICAL_REAL_DATA' | 'OPERATOR_SUPPLIED_ORBIT_DATA' | 'SIMULATED_DATA'
    >;
    missionId: string;
    spacecraftId: string;
    csvText: string;
    labelsCsvText?: string;
  }) => Promise<void>;
}

export function ImportDatasetModal({
  isOpen,
  onClose,
  onImport,
}: ImportDatasetModalProps) {
  const [schemaType, setSchemaType] = useState<'opssat' | 'esa' | 'generic'>('opssat');
  const [name, setName] = useState('Imported OPSSAT-AD Extract');
  const [missionId, setMissionId] = useState('OPS-SAT-AD');
  const [spacecraftId, setSpacecraftId] = useState('OPS-SAT (NORAD 44878)');
  const [classification, setClassification] = useState<
    Extract<
      DataClassification,
      'HISTORICAL_REAL_DATA' | 'OPERATOR_SUPPLIED_ORBIT_DATA' | 'SIMULATED_DATA'
    >
  >('HISTORICAL_REAL_DATA');
  const [csvText, setCsvText] = useState('');
  const [labelsCsvText, setLabelsCsvText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleFileRead = async (file: File | undefined) => {
    if (!file) return;
    const txt = await file.text();
    setCsvText(txt.slice(0, 440000));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onImport({
        datasetId:
          schemaType === 'opssat'
            ? 'opssat-ad-15108715'
            : schemaType === 'esa'
              ? 'esa-ad-12528696'
              : undefined,
        name,
        schemaType,
        classification,
        missionId,
        spacecraftId,
        csvText,
        labelsCsvText: labelsCsvText.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse telemetry CSV.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Import Spacecraft Telemetry CSV"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="sg-glass-panel w-full max-w-2xl rounded-2xl border border-[#153E63] p-5 text-xs">
        <div className="flex items-center justify-between border-b border-[#153E63]/70 pb-3">
          <div className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-[#EEF6FF]">
                Ingest Real ESA / OPS-SAT or Operator CSV
              </h2>
              <p className="text-[11px] text-[#91A9C1]">
                Uses dataset-specific schema normalization while preserving original source records.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close import dialog"
            className="rounded-lg border border-[#153E63] p-1.5 text-[#91A9C1] hover:text-[#EEF6FF]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold uppercase text-[#91A9C1]">
                Dataset Schema Parser
              </span>
              <select
                value={schemaType}
                onChange={(e) => {
                  const val = e.target.value as 'opssat' | 'esa' | 'generic';
                  setSchemaType(val);
                  if (val === 'opssat') {
                    setName('OPS-SAT Anomaly Detection Dataset');
                    setMissionId('OPS-SAT-AD');
                    setSpacecraftId('OPS-SAT (NORAD 44878)');
                  } else if (val === 'esa') {
                    setName('ESA Anomaly Dataset (ESA-AD)');
                    setMissionId('ESA-Mission1');
                    setSpacecraftId('ESA-Mission1');
                  } else {
                    setName('Operator Telemetry Upload');
                    setMissionId('OPERATOR-MISSION');
                    setSpacecraftId('Operator Spacecraft');
                    setClassification('OPERATOR_SUPPLIED_ORBIT_DATA');
                  }
                }}
                className="h-9 w-full rounded-xl border border-[#153E63] bg-[#040E1F] px-3 text-xs text-[#EEF6FF]"
              >
                <option value="opssat">OPS-SAT segments.csv (Zenodo 15108715)</option>
                <option value="esa">ESA-AD Multivariate / Long CSV (Zenodo 12528696)</option>
                <option value="generic">Generic Operator CSV (timestamp,channel,value,unit)</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold uppercase text-[#91A9C1]">
                Data Classification
              </span>
              <select
                value={classification}
                onChange={(e) =>
                  setClassification(
                    e.target.value as Extract<
                      DataClassification,
                      'HISTORICAL_REAL_DATA' | 'OPERATOR_SUPPLIED_ORBIT_DATA' | 'SIMULATED_DATA'
                    >
                  )
                }
                className="h-9 w-full rounded-xl border border-[#153E63] bg-[#040E1F] px-3 text-xs text-[#EEF6FF]"
              >
                <option value="HISTORICAL_REAL_DATA">HISTORICAL_REAL_DATA</option>
                <option value="OPERATOR_SUPPLIED_ORBIT_DATA">OPERATOR_SUPPLIED_ORBIT_DATA</option>
                <option value="SIMULATED_DATA">SIMULATED_DATA</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold uppercase text-[#91A9C1]">
                Upload CSV File (Optional)
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleFileRead(e.target.files?.[0])}
                className="w-full rounded-xl border border-[#153E63] bg-[#040E1F] p-1.5 text-[11px] text-[#91A9C1]"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold uppercase text-[#91A9C1]">
                Mission / Dataset Label
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="h-9 w-full rounded-xl border border-[#153E63] bg-[#040E1F] px-3 text-xs text-[#EEF6FF]"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-[10px] font-semibold uppercase text-[#91A9C1]">
              Telemetry CSV Content
            </span>
            <textarea
              rows={5}
              required
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={
                schemaType === 'opssat'
                  ? 'timestamp,channel,value,label,segment,sampling,train\n2022-05-01T10:00:00Z,CADC0872,-124.5,0,12,60,1'
                  : schemaType === 'esa'
                    ? 'timestamp,channel_41,channel_44\n2020-01-01T00:00:00Z,0.12,0.54'
                    : 'timestamp,channel,value,unit,subsystem\n2026-12-28T10:00:00Z,bus_temp,24.1,°C,Thermal'
              }
              className="w-full rounded-xl border border-[#153E63] bg-[#020713] p-2.5 font-mono text-[11px] text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
            />
          </label>

          {schemaType === 'esa' && (
            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold uppercase text-[#91A9C1]">
                Optional ESA labels.csv Content
              </span>
              <textarea
                rows={2}
                value={labelsCsvText}
                onChange={(e) => setLabelsCsvText(e.target.value)}
                placeholder="ID,Channel,StartTime,EndTime,Category"
                className="w-full rounded-xl border border-[#153E63] bg-[#020713] p-2 font-mono text-[11px] text-[#EEF6FF]"
              />
            </label>
          )}

          {error && (
            <p className="rounded-lg border border-rose-400/45 bg-rose-500/10 p-2 text-[11px] text-rose-200">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#153E63] px-4 py-1.5 font-semibold text-[#91A9C1] hover:text-[#EEF6FF]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || csvText.trim().length < 10}
              className="sg-primary-btn rounded-xl px-4 py-1.5 font-semibold text-[#EEF6FF] disabled:opacity-45"
            >
              {submitting ? 'Parsing & Ingesting...' : 'Ingest Dataset'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
