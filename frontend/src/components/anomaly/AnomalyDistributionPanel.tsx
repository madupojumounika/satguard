import { CheckCircle2, Lightbulb } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';

interface AnomalyDistributionPanelProps {
  distribution: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  quickInsights: string[];
}

export function AnomalyDistributionPanel({
  distribution,
  quickInsights,
}: AnomalyDistributionPanelProps) {
  const segments = [
    { name: 'Critical', value: distribution.critical, color: '#EF4444' },
    { name: 'High', value: distribution.high, color: '#F97316' },
    { name: 'Medium', value: distribution.medium, color: '#FACC15' },
    { name: 'Low', value: distribution.low, color: '#13AAFF' },
  ];

  const nonZero = segments.filter((s) => s.value > 0);
  const donutData =
    nonZero.length > 0
      ? nonZero
      : [{ name: 'None', value: 1, color: '#133256' }];

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-4 backdrop-blur-md">
        <h2 className="mb-3 text-sm font-semibold text-[#EEF6FF]">
          Anomaly Distribution
        </h2>

        <div className="flex items-center gap-4">
          <div className="relative h-28 w-28 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={donutData}
                  dataKey="value"
                  innerRadius={34}
                  outerRadius={48}
                  paddingAngle={nonZero.length > 1 ? 3 : 0}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {donutData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-xl font-bold leading-none text-[#EEF6FF]">
                {distribution.total}
              </span>
              <span className="mt-0.5 text-[10px] text-[#8EA7C0]">Total</span>
            </div>
          </div>

          <div className="flex-1 space-y-1.5 text-xs">
            {segments.map((seg) => (
              <div
                key={seg.name}
                className="flex items-center justify-between text-[#D8E7F6]"
              >
                <span className="inline-flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span>{seg.name}</span>
                </span>
                <span className="font-mono font-semibold text-[#EEF6FF]">
                  {seg.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-4 backdrop-blur-md">
        <div className="mb-2.5 flex items-center gap-2">
          <Lightbulb className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#EEF6FF]">
            Quick Insights
          </h2>
        </div>

        <ul className="space-y-2 text-xs text-[#D8E7F6]">
          {quickInsights.length === 0 ? (
            <li className="text-[#8EA7C0]">
              Run detection on an ingested dataset to populate analytical findings.
            </li>
          ) : (
            quickInsights.map((line, i) => (
              <li key={i} className="flex items-start gap-2 leading-relaxed">
                <CheckCircle2
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400"
                  aria-hidden="true"
                />
                <span>{line}</span>
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}
