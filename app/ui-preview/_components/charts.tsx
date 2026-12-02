'use client';

import * as React from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { cn } from '@/lib/utils';

// Categorical order (validated: CVD-separated, >=3:1 on white). Always assign in this order.
export const SERIES = ['#2C5494', '#13A08F', '#B87A0F', '#C2415B', '#7A5AC8'];
const GRID = '#E6EAF0';
const AXIS = '#6B7686';

export function ChartCard({ title, description, action, children, className }: { title: string; description?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-xl border bg-card shadow-surface', className)}>
      <div className="flex items-start justify-between gap-3 px-5 pt-4">
        <div>
          <p className="text-[15px] font-semibold">{title}</p>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      <div className="px-3 pb-3 pt-2">{children}</div>
    </div>
  );
}

function TipBox({ active, payload, label, money }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-card px-3 py-2 text-xs shadow-raised">
      {label !== undefined && <p className="mb-1 font-medium text-foreground">{label}</p>}
      {payload.map((p: any) => (
        <p key={p.dataKey ?? p.name} className="flex items-center gap-2 text-muted-foreground">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color || p.payload?.fill }} />
          <span>{p.name}</span>
          <span className="ml-auto pl-3 font-medium tabular text-foreground">
            {money ? Number(p.value).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }) : Number(p.value).toLocaleString()}
          </span>
        </p>
      ))}
    </div>
  );
}

const axisProps = { tick: { fill: AXIS, fontSize: 11 }, axisLine: false, tickLine: false } as const;

export function TrendArea({ data, keys, money, height = 240 }: { data: any[]; keys: { key: string; name: string }[]; money?: boolean; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          {keys.map((k, i) => (
            <linearGradient key={k.key} id={`ga-${k.key}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={SERIES[i]} stopOpacity={0.18} />
              <stop offset="100%" stopColor={SERIES[i]} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="label" {...axisProps} />
        <YAxis {...axisProps} width={money ? 56 : 32} tickFormatter={v => (money ? `$${Math.round(v / 1000)}k` : v)} />
        <Tooltip content={<TipBox money={money} />} cursor={{ stroke: '#94A3B8', strokeDasharray: '3 3' }} />
        {keys.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: AXIS }} />}
        {keys.map((k, i) => (
          <Area key={k.key} type="monotone" dataKey={k.key} name={k.name} stroke={SERIES[i]} strokeWidth={2} fill={`url(#ga-${k.key})`} activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} animationDuration={700} />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function Bars({ data, keys, money, height = 240, layout = 'vertical' }: { data: any[]; keys: { key: string; name: string }[]; money?: boolean; height?: number; layout?: 'vertical' | 'horizontal' }) {
  const horizontal = layout === 'horizontal';
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} barGap={2} barCategoryGap={horizontal ? 8 : '28%'}>
        <CartesianGrid stroke={GRID} vertical={horizontal} horizontal={!horizontal} />
        {horizontal ? (
          <>
            <XAxis type="number" {...axisProps} tickFormatter={v => (money ? `$${Math.round(v / 1000)}k` : v)} />
            <YAxis type="category" dataKey="label" {...axisProps} width={120} />
          </>
        ) : (
          <>
            <XAxis dataKey="label" {...axisProps} />
            <YAxis {...axisProps} width={money ? 56 : 32} tickFormatter={v => (money ? `$${Math.round(v / 1000)}k` : v)} />
          </>
        )}
        <Tooltip content={<TipBox money={money} />} cursor={{ fill: 'rgba(148,163,184,0.12)' }} />
        {keys.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: AXIS }} />}
        {keys.map((k, i) => (
          <Bar key={k.key} dataKey={k.key} name={k.name} fill={SERIES[i]} radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={horizontal ? 16 : 28} animationDuration={600} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Donut({ data, height = 220, centerLabel, centerValue }: { data: { name: string; value: number }[]; height?: number; centerLabel?: string; centerValue?: string }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <div className="flex items-center gap-4">
      <div className="relative shrink-0" style={{ width: height, height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip content={<TipBox />} />
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="64%" outerRadius="92%" paddingAngle={1.5} stroke="#fff" strokeWidth={2} animationDuration={700}>
              {data.map((d, i) => (
                <Cell key={d.name} fill={SERIES[i % SERIES.length]} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <p className="tabular text-2xl font-semibold leading-none">{centerValue ?? total}</p>
          {centerLabel && <p className="mt-1 text-[11px] text-muted-foreground">{centerLabel}</p>}
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: SERIES[i % SERIES.length] }} />
            <span className="truncate text-slate-700">{d.name}</span>
            <span className="ml-auto tabular font-medium">{d.value}</span>
            <span className="w-10 text-right tabular text-xs text-muted-foreground">{Math.round((d.value / (total || 1)) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* Proportional bar: one row, segments sized by value, legend underneath. */
export function StackedMeter({ data }: { data: { name: string; value: number }[] }) {
  const total = data.reduce((a, d) => a + d.value, 0) || 1;
  return (
    <div>
      <div className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full">
        {data.map((d, i) => (
          <div key={d.name} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(d.value / total) * 100}%`, background: SERIES[i % SERIES.length] }} title={`${d.name}: ${d.value}`} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {data.map((d, i) => (
          <span key={d.name} className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm" style={{ background: SERIES[i % SERIES.length] }} />
            {d.name} <span className="tabular font-medium text-foreground">{d.value}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export { Line, LineChart };
