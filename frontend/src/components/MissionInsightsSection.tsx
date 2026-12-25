import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CartesianGrid,
  Line as RechartsLine,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  Orbit,
  ShieldAlert,
} from 'lucide-react';

interface CelesTrakGP {
  OBJECT_NAME: string;
  NORAD_CAT_ID: number;
  EPOCH: string;
  MEAN_MOTION: number;
}

interface TelemetrySamplePoint {
  time: string;
  temperature: number;
  voltage: number;
  current: number;
}

const ILLUSTRATIVE_TELEMETRY: TelemetrySamplePoint[] = [
  { time: '10:00', temperature: 22.4, voltage: 28.4, current: 4.2 },
  { time: '10:30', temperature: 23.0, voltage: 28.3, current: 4.4 },
  { time: '11:00', temperature: 23.5, voltage: 28.2, current: 4.5 },
  { time: '11:30', temperature: 29.6, voltage: 27.1, current: 5.9 },
  { time: '12:00', temperature: 24.1, voltage: 28.1, current: 4.4 },
];

export function MissionInsightsSection() {
  const [gpRecord, setGpRecord] = useState<CelesTrakGP | null>(null);
  const [gpError, setGpError] = useState<boolean>(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch('https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=json', {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error('CelesTrak unavailable');
        return res.json() as Promise<CelesTrakGP[]>;
      })
      .then((rows) => {
        if (Array.isArray(rows) && rows.length > 0 && rows[0].MEAN_MOTION) {
          setGpRecord(rows[0]);
          setGpError(false);
        } else {
          setGpError(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setGpError(true);
        }
      });

    return () => controller.abort();
  }, []);

  const derivedOrbit = useMemo(() => {
    if (!gpRecord || !gpRecord.MEAN_MOTION) return null;
    const mu = 398600.4418;
    const rEarth = 6378.137;
    const periodMinutes = 1440 / gpRecord.MEAN_MOTION;
    const nRadPerSec = (gpRecord.MEAN_MOTION * 2 * Math.PI) / 86400;
    const semiMajorAxis = Math.cbrt(mu / (nRadPerSec * nRadPerSec));
    const altitudeKm = semiMajorAxis - rEarth;
    return {
      periodMinutes: periodMinutes.toFixed(1),
      altitudeKm: altitudeKm.toFixed(1),
    };
  }, [gpRecord]);

  return (
    <section id="insights" className="relative z-10 px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col justify-center lg:col-span-3">
            <span className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-[#13AAFF]">
              05 / Mission Insights
            </span>
            <h2 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight text-[#EEF6FF]">
              See Beyond the Orbit.{' '}
              <span className="text-[#F4B860]">Understand the Mission.</span>
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#91A9C1]">
              Explore the intelligence behind satellite tracking, spacecraft telemetry and
              AI-powered health assessment.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3 lg:col-span-9">
            <article className="sg-glass-panel flex flex-col justify-between rounded-2xl p-5">
              <div>
                <div className="flex items-center gap-2">
                  <Orbit className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
                  <h3 className="font-display text-base font-bold text-[#EEF6FF]">
                    Orbital Intelligence
                  </h3>
                </div>

                <div className="mt-4 grid grid-cols-12 items-center gap-3">
                  <div className="relative col-span-5 flex h-36 items-center justify-center overflow-hidden rounded-xl border border-[#153E63]/75 bg-[#030B1A]">
                    <div
                      className="sg-real-globe relative h-24 w-24 rounded-full shadow-[inset_-14px_-10px_22px_rgba(2,7,19,0.88),0_0_24px_rgba(19,170,255,0.45)]"
                      aria-hidden="true"
                    >
                      <div className="absolute inset-0 rounded-full border border-[#13AAFF]/40" />
                    </div>
                    <svg
                      viewBox="0 0 120 120"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                      aria-hidden="true"
                    >
                      <ellipse
                        cx="60"
                        cy="60"
                        rx="52"
                        ry="20"
                        transform="rotate(-24 60 60)"
                        fill="none"
                        stroke="#13AAFF"
                        strokeOpacity="0.65"
                        strokeWidth="1.2"
                      />
                      <circle cx="102" cy="40" r="3.2" fill="#34D399" />
                    </svg>
                  </div>

                  <dl className="col-span-7 space-y-1.5 text-[11px]">
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#91A9C1]">NORAD ID</dt>
                      <dd className="font-semibold text-[#EEF6FF]">
                        {gpRecord ? gpRecord.NORAD_CAT_ID : '25544'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#91A9C1]">Altitude</dt>
                      <dd className="font-semibold text-[#EEF6FF]">
                        {derivedOrbit ? `≈ ${derivedOrbit.altitudeKm} km` : 'Awaiting GP'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#91A9C1]">Orbital Period</dt>
                      <dd className="font-semibold text-[#EEF6FF]">
                        {derivedOrbit ? `≈ ${derivedOrbit.periodMinutes} min` : 'Awaiting GP'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#91A9C1]">Epoch</dt>
                      <dd className="truncate font-semibold text-[#EEF6FF]">
                        {gpRecord ? gpRecord.EPOCH.slice(0, 16) : gpError ? 'Offline' : '...'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#91A9C1]">Source</dt>
                      <dd className="font-semibold text-[#13AAFF]">CelesTrak</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#91A9C1]">Freshness</dt>
                      <dd className="font-semibold text-emerald-300">
                        {gpRecord ? 'Live GP' : 'Catalog'}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              <div className="mt-5 border-t border-[#153E63]/60 pt-3">
                <Link
                  to="/orbital-intelligence"
                  className="sg-secondary-btn flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#EEF6FF]"
                >
                  <span>Explore Intelligence</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
                </Link>
              </div>
            </article>

            <article className="sg-glass-panel flex flex-col justify-between rounded-2xl p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
                    <h3 className="font-display text-base font-bold text-[#EEF6FF]">
                      Telemetry Intelligence
                    </h3>
                  </div>
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-medium text-amber-300">
                    Simulated
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-center gap-3 text-[10px] text-[#91A9C1]">
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[#13AAFF]" /> Temperature
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[#A78BFA]" /> Voltage
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[#FBBF24]" /> Current
                  </span>
                </div>

                <div className="mt-2 h-32 w-full rounded-xl border border-[#153E63]/75 bg-[#030B1A]/90 p-1.5">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={ILLUSTRATIVE_TELEMETRY}>
                      <CartesianGrid stroke="#153E63" strokeDasharray="3 3" strokeOpacity={0.35} />
                      <XAxis dataKey="time" stroke="#91A9C1" fontSize={9} />
                      <YAxis stroke="#91A9C1" fontSize={9} width={26} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#07182B',
                          borderColor: '#153E63',
                          borderRadius: '8px',
                          fontSize: '10px',
                          color: '#EEF6FF',
                        }}
                      />
                      <ReferenceArea
                        x1="11:00"
                        x2="12:00"
                        fill="#EF4444"
                        fillOpacity={0.12}
                        stroke="#EF4444"
                        strokeOpacity={0.35}
                      />
                      <RechartsLine
                        type="monotone"
                        dataKey="temperature"
                        stroke="#13AAFF"
                        strokeWidth={1.8}
                        dot={{ r: 2 }}
                      />
                      <RechartsLine
                        type="monotone"
                        dataKey="voltage"
                        stroke="#A78BFA"
                        strokeWidth={1.8}
                        dot={{ r: 2 }}
                      />
                      <RechartsLine
                        type="monotone"
                        dataKey="current"
                        stroke="#FBBF24"
                        strokeWidth={1.8}
                        dot={{ r: 2 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2 text-[10px] text-[#91A9C1]">
                  <span className="rounded border border-[#153E63] bg-[#061326] px-2 py-0.5">
                    Illustrative Benchmark
                  </span>
                  <span>ESA / OPS-SAT Reference</span>
                </div>
              </div>

              <div className="mt-4 border-t border-[#153E63]/60 pt-3">
                <Link
                  to="/telemetry-intelligence"
                  className="sg-secondary-btn flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#EEF6FF]"
                >
                  <span>Explore Intelligence</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
                </Link>
              </div>
            </article>

            <article className="sg-glass-panel flex flex-col justify-between rounded-2xl p-5">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
                  <h3 className="font-display text-base font-bold text-[#EEF6FF]">
                    Predictive Health Intelligence
                  </h3>
                </div>

                <div className="mt-4 grid grid-cols-12 items-center gap-3">
                  <div className="col-span-4 flex h-32 items-center justify-center rounded-xl border border-[#153E63]/75 bg-[#030B1A] p-2">
                    <svg viewBox="0 0 64 76" className="h-full w-full" aria-hidden="true">
                      <polygon
                        points="32,8 52,18 52,52 32,64 12,52 12,18"
                        fill="#0A2544"
                        stroke="#13AAFF"
                        strokeWidth="1.2"
                      />
                      <line x1="32" y1="8" x2="32" y2="64" stroke="#153E63" strokeWidth="1" />
                      <line x1="12" y1="18" x2="52" y2="52" stroke="#153E63" strokeWidth="1" />
                      <rect x="20" y="25" width="24" height="16" rx="2" fill="#F59E0B" fillOpacity="0.25" stroke="#FBBF24" strokeWidth="1.2" />
                      <circle cx="32" cy="33" r="3" fill="#FBBF24" />
                    </svg>
                  </div>

                  <dl className="col-span-8 space-y-1.5 text-[11px]">
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#91A9C1]">Anomaly</dt>
                      <dd className="text-right font-semibold text-[#EEF6FF]">Temp Deviation</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#91A9C1]">Channels</dt>
                      <dd className="text-right font-mono text-[10px] text-[#13AAFF]">
                        THERM · BUS_V
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#91A9C1]">Subsystem</dt>
                      <dd className="text-right font-semibold text-[#EEF6FF]">Thermal / EPS</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#91A9C1]">Confidence</dt>
                      <dd className="text-right font-semibold text-[#EEF6FF]">
                        0.74 (±0.26 Unc.)
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#91A9C1]">Window</dt>
                      <dd className="text-right font-semibold text-[#EEF6FF]">T+11:30 Sample</dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-3 rounded-lg border border-[#153E63]/70 bg-[#061326]/90 px-2.5 py-1.5 text-center text-[10px] text-[#91A9C1]">
                  AI Assessment (Decision Support · Not Confirmed Failure)
                </div>
              </div>

              <div className="mt-4 border-t border-[#153E63]/60 pt-3">
                <Link
                  to="/anomaly-detection"
                  className="sg-secondary-btn flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#EEF6FF]"
                >
                  <span>Explore Intelligence</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
                </Link>
              </div>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}
