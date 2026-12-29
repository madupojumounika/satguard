import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Code2, Database, ShieldCheck, X } from 'lucide-react';
import { DataClassificationBadge } from '../dashboard/DataClassificationBadge';
import type { NormalizedTelemetryRecord } from '../../types/telemetry';

interface RawTelemetryDrawerProps {
  record: NormalizedTelemetryRecord | null;
  onClose: () => void;
}

export function RawTelemetryDrawer({ record, onClose }: RawTelemetryDrawerProps) {
  const [rawFormat, setRawFormat] = useState<'json' | 'csv'>('json');

  useEffect(() => {
    if (!record) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [record, onClose]);

  if (!record || typeof document === 'undefined') return null;

  const csvKeys = Object.keys(record.rawRecord);
  const rawCsvSnippet = [
    csvKeys.join(','),
    csvKeys.map((k) => String(record.rawRecord[k] ?? '')).join(','),
  ].join('\n');

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Raw Telemetry Inspector"
      onClick={onClose}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sg-glass-panel flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#153E63] p-4 text-xs shadow-2xl sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#153E63]/70 pb-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-xl border border-[#153E63] bg-[#040E1F] px-2.5 py-1.5 text-[11px] font-semibold text-[#7AD6FF] transition hover:border-[#13AAFF] hover:text-[#EEF6FF]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back</span>
            </button>
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 shrink-0 text-[#13AAFF]" aria-hidden="true" />
              <div>
                <h2 className="font-display text-sm font-bold text-[#EEF6FF] sm:text-base">
                  Raw Telemetry Inspector
                </h2>
                <p className="font-mono text-[10px] text-[#7AD6FF]">
                  Record: {record.sourceRecordId} · {record.datasetVersion}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close raw inspector"
            className="rounded-lg border border-[#153E63] bg-[#040E1F] p-1.5 text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 flex-1 space-y-3.5 overflow-y-auto pr-1">
          <div className="rounded-xl border border-[#153E63]/75 bg-[#040E1F]/85 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-bold text-[#EEF6FF]">
                <Database className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
                <span>Normalized Application Schema</span>
              </span>
              <DataClassificationBadge classification={record.dataClassification} compact />
            </div>

            <dl className="grid grid-cols-1 gap-2 text-[11px] sm:grid-cols-2">
              <div>
                <dt className="text-[#91A9C1]">Channel</dt>
                <dd className="break-words font-semibold text-[#EEF6FF]">
                  {record.channelName} ({record.channelId})
                </dd>
              </div>
              <div>
                <dt className="text-[#91A9C1]">Subsystem</dt>
                <dd className="text-[#7AD6FF]">{record.subsystem}</dd>
              </div>
              <div>
                <dt className="text-[#91A9C1]">Normalized Value</dt>
                <dd className="font-mono font-bold text-[#EEF6FF]">
                  {record.value === null ? 'NULL (Missing)' : `${record.value} ${record.unit}`}
                </dd>
              </div>
              <div>
                <dt className="text-[#91A9C1]">Timestamp</dt>
                <dd className="break-all font-mono text-[#7AD6FF]">{record.timestamp}</dd>
              </div>
              <div>
                <dt className="text-[#91A9C1]">Quality Flags</dt>
                <dd className="font-mono text-amber-300">{record.qualityFlags.join(', ')}</dd>
              </div>
              <div>
                <dt className="text-[#91A9C1]">Anomaly Annotation</dt>
                <dd className="break-words font-mono text-[#EEF6FF]">
                  {record.anomalyLabel === 'none'
                    ? 'None'
                    : `${record.anomalyLabel}: ${record.anomalyDetail ?? ''}`}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-[#153E63]/75 bg-[#040E1F]/85 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-bold text-[#EEF6FF]">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span>Original Unaltered Source Payload</span>
              </span>

              <div className="inline-flex rounded-lg border border-[#153E63] bg-[#020713] p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => setRawFormat('json')}
                  className={`rounded px-2 py-0.5 font-mono ${
                    rawFormat === 'json' ? 'bg-[#0755DB] text-[#EEF6FF]' : 'text-[#91A9C1]'
                  }`}
                >
                  JSON
                </button>
                <button
                  type="button"
                  onClick={() => setRawFormat('csv')}
                  className={`rounded px-2 py-0.5 font-mono ${
                    rawFormat === 'csv' ? 'bg-[#0755DB] text-[#EEF6FF]' : 'text-[#91A9C1]'
                  }`}
                >
                  CSV Row
                </button>
              </div>
            </div>

            <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-[#153E63]/65 bg-[#020713] p-3 font-mono text-[11px] leading-relaxed text-[#7AD6FF]">
              {rawFormat === 'json'
                ? JSON.stringify(record.rawRecord, null, 2)
                : rawCsvSnippet}
            </pre>

            <div className="mt-2.5 space-y-1 border-t border-[#153E63]/55 pt-2 text-[10px] text-[#91A9C1]">
              <p>
                <strong className="text-[#EEF6FF]">Source Provenance:</strong>{' '}
                {record.sourceMetadata.sourceName} · License: {record.sourceMetadata.license}
              </p>
              {record.sourceMetadata.recordUrl && (
                <p>
                  <strong className="text-[#EEF6FF]">Dataset Archive:</strong>{' '}
                  <a
                    href={record.sourceMetadata.recordUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="break-all text-[#13AAFF] hover:underline"
                  >
                    {record.sourceMetadata.recordUrl}
                  </a>
                </p>
              )}
              <p>
                <strong className="text-[#EEF6FF]">Validation Rule:</strong> Original measurements and missing values are preserved verbatim without overwriting source data.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
