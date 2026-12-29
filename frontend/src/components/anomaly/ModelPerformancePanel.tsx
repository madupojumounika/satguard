import { AlertCircle, TrendingUp } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import type { EvaluationMetrics } from '../../types/anomaly';

interface ModelPerformancePanelProps {
  evaluation: EvaluationMetrics;
  modelVersion: string;
  engineLabel: string;
}

export function ModelPerformancePanel({
  evaluation,
  modelVersion,
  engineLabel,
}: ModelPerformancePanelProps) {
  const f1 = evaluation.available && evaluation.f1Score !== null ? evaluation.f1Score : 0;
  const ringData = evaluation.available
    ? [
        { name: 'F1', value: Math.max(0, Math.min(100, f1)), color: '#22C55E' },
        {
          name: 'Gap',
          value: Math.max(0, 100 - Math.min(100, f1)),
          color: '#132C4E',
        },
      ]
    : [{ name: 'Unvalidated', value: 100, color: '#132C4E' }];

  const testPct = Math.round((1 - evaluation.splitRatio) * 100);

  return (
    <section className="rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-4 backdrop-blur-md">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#EEF6FF]">
            Model Performance
          </h2>
        </div>
        <span className="rounded bg-[#082246] px-2 py-0.5 font-mono text-[10px] text-[#7AD6FF]">
          {evaluation.available ? 'Chrono Test' : 'Unvalidated'}
        </span>
      </div>

      {evaluation.available && evaluation.f1Score !== null ? (
        <div>
          <div className="flex items-center gap-4">
            <div className="relative h-24 w-24 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={ringData}
                    dataKey="value"
                    startAngle={90}
                    endAngle={-270}
                    innerRadius={31}
                    outerRadius={42}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    {ringData.map((item) => (
                      <Cell key={item.name} fill={item.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-base font-bold text-[#EEF6FF]">
                  {evaluation.f1Score.toFixed(1)}%
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-1">
              <p className="text-[11px] font-medium text-[#91A9C1]">F1 Score</p>
              <p className="font-display text-xl font-bold text-[#EEF6FF]">
                {evaluation.f1Score.toFixed(1)}%
              </p>
              <p className="text-[11px] text-emerald-300">
                P: {evaluation.precision?.toFixed(1)}% · R:{' '}
                {evaluation.recall?.toFixed(1)}%
              </p>
            </div>
          </div>

          {evaluation.confusionMatrix && (
            <div className="mt-3 grid grid-cols-4 gap-1.5 rounded-xl border border-[#153E63]/70 bg-[#040E1F]/65 p-2 text-center font-mono text-[10px]">
              <div>
                <div className="text-[#8EA7C0]">TP</div>
                <div className="font-semibold text-emerald-300">
                  {evaluation.confusionMatrix.tp}
                </div>
              </div>
              <div>
                <div className="text-[#8EA7C0]">FP</div>
                <div className="font-semibold text-amber-300">
                  {evaluation.confusionMatrix.fp}
                </div>
              </div>
              <div>
                <div className="text-[#8EA7C0]">TN</div>
                <div className="font-semibold text-sky-300">
                  {evaluation.confusionMatrix.tn}
                </div>
              </div>
              <div>
                <div className="text-[#8EA7C0]">FN</div>
                <div className="font-semibold text-rose-300">
                  {evaluation.confusionMatrix.fn}
                </div>
              </div>
            </div>
          )}

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 text-[10px] text-[#8EA7C0]">
            <span>
              FPR: {evaluation.falsePositiveRate?.toFixed(2)}%
              {evaluation.meanDetectionDelaySeconds !== null
                ? ` · Delay: ${evaluation.meanDetectionDelaySeconds}s`
                : ''}
            </span>
            <span>
              Test Set: {testPct}% | {modelVersion}
            </span>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div>
              <p className="font-semibold text-amber-200">
                Ground-Truth Validation Unavailable
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#D8E7F6]">
                {evaluation.message}
              </p>
            </div>
          </div>
          <p className="mt-2 border-t border-amber-400/20 pt-2 font-mono text-[10px] text-[#91A9C1]">
            Engine: {engineLabel} · {modelVersion}
          </p>
        </div>
      )}
    </section>
  );
}
