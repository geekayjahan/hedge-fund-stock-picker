'use client';
// Hero 3 (spec §2 Look): a seismograph-style chart, adapted from the ui-feed.dev "seismograph event list" pattern.
// The trace is drawn on graph paper over a real time axis; each 10-K filing date is an event tick on that axis.
// Recharts draws the trace in only when the visitor allows motion; under prefers-reduced-motion it renders still.
import {
  CartesianGrid, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis,
} from 'recharts';
import { useReducedMotion } from '@/components/site/motion';

export interface SeriesPoint { t: number; fy: number; [k: string]: number | null }
export interface FilingEvent { t: number; label: string }
export interface Trace { key: string; label: string; dash?: string; accent?: boolean }

const INK = '#1A1A1A';
const ACCENT = '#C2410C';
const GRID = '#E4E0D6';
const fmtDate = (t: number) => new Date(t).toISOString().slice(0, 10);

export function Seismograph({
  series, events, traces, unit, title,
}: { series: SeriesPoint[]; events: FilingEvent[]; traces: Trace[]; unit: 'USD' | '%'; title: string }) {
  const reduce = useReducedMotion();
  const ts = [...series.map((s) => s.t), ...events.map((e) => e.t)];
  const pad = 40 * 864e5;
  const domain: [number, number] = [Math.min(...ts) - pad, Math.max(...ts) + pad];
  const fmtVal = (v: number) => (unit === '%' ? `${v.toFixed(0)}%` : v >= 1e9 ? `${(v / 1e9).toFixed(v >= 1e10 ? 0 : 1)}B` : `${(v / 1e6).toFixed(0)}M`);
  const years = series.map((s) => s.t);

  return (
    <div className="seis" role="img" aria-label={title} data-hero="seismograph">
      <LineChart
        key={reduce ? 'still' : 'draw'}
        responsive
        data={series}
        style={{ width: '100%', height: 230 }}
        margin={{ top: 22, right: 18, bottom: 4, left: 4 }}
      >
        <CartesianGrid stroke={GRID} strokeDasharray="" vertical horizontal />
        <XAxis
          dataKey="t" type="number" scale="time" domain={domain} ticks={years}
          tickFormatter={(t) => `FY${new Date(t).getUTCFullYear()}`}
          tick={{ fontSize: 11, fontFamily: 'var(--font-mono)', fill: '#6B6B66' }}
          stroke={INK} tickLine={false}
        />
        <YAxis
          tickFormatter={fmtVal} width={46}
          tick={{ fontSize: 11, fontFamily: 'var(--font-mono)', fill: '#6B6B66' }}
          stroke={INK} tickLine={false} axisLine={false}
        />
        {events.map((e) => (
          <ReferenceLine
            key={e.t} x={e.t} stroke={ACCENT} strokeWidth={1} strokeDasharray="2 3"
            label={{ value: '10-K', position: 'top', fontSize: 10, fontFamily: 'var(--font-mono)', fill: ACCENT }}
          />
        ))}
        <Tooltip
          isAnimationActive={false}
          labelFormatter={(t) => `Period end ${fmtDate(Number(t))}`}
          formatter={(v, name) => [v === null || v === undefined ? 'Data missing' : fmtVal(Number(v)), traces.find((x) => x.key === name)?.label || String(name)]}
          contentStyle={{ fontFamily: 'var(--font-mono)', fontSize: 12, border: `1px solid ${INK}`, borderRadius: 0 }}
        />
        {traces.map((tr) => (
          <Line
            key={tr.key} dataKey={tr.key} name={tr.key} type="linear"
            stroke={tr.accent ? ACCENT : INK} strokeWidth={tr.accent ? 2 : 1.4} strokeDasharray={tr.dash}
            dot={{ r: 2.5, strokeWidth: 0, fill: tr.accent ? ACCENT : INK }} activeDot={{ r: 4 }}
            connectNulls={false}
            isAnimationActive={!reduce} animationDuration={1400} animationEasing="linear"
          />
        ))}
      </LineChart>
    </div>
  );
}
