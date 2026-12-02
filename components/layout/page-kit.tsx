'use client';

import * as React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

/* Page header: title, one line on what the page is for, and the page's actions. */
export function PageHeader({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between', className)}>
      <div className="min-w-0">
        <h2 className="text-2xl font-semibold tracking-[-0.02em] text-foreground">{title}</h2>
        {description && <p className="mt-1 max-w-[70ch] text-sm text-muted-foreground">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* A labelled number. Optional trend and sparkline; clickable when href/onClick is set. */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'navy',
  trend,
  spark,
  href,
  onClick,
  loading,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: 'navy' | 'teal' | 'amber' | 'rose' | 'slate';
  trend?: { value: number; label?: string };
  spark?: number[];
  href?: string;
  onClick?: () => void;
  loading?: boolean;
}) {
  const toneMap = {
    navy: { icon: 'bg-blue-50 text-blue-700', spark: '#2C5494' },
    teal: { icon: 'bg-secondary-50 text-secondary-700', spark: '#22736B' },
    amber: { icon: 'bg-amber-50 text-amber-700', spark: '#B7791F' },
    rose: { icon: 'bg-rose-50 text-rose-700', spark: '#C53030' },
    slate: { icon: 'bg-slate-100 text-slate-700', spark: '#5B6779' },
  }[tone];

  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        {Icon && (
          <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg', toneMap.icon)}>
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <div className="mt-2 flex items-end justify-between gap-3">
        <div>
          {loading ? (
            <div className="h-8 w-20 animate-pulse rounded bg-slate-200/70" />
          ) : (
            <p className="tabular text-[28px] font-semibold leading-none tracking-[-0.02em] text-foreground">{value}</p>
          )}
          {(trend || hint) && (
            <div className="mt-2 flex items-center gap-1.5 text-xs">
              {trend && (
                <span
                  className={cn(
                    'inline-flex items-center gap-0.5 rounded px-1 py-0.5 font-medium tabular',
                    trend.value > 0 ? 'bg-emerald-50 text-emerald-700' : trend.value < 0 ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'
                  )}
                >
                  {trend.value > 0 ? <ArrowUpRight className="h-3 w-3" /> : trend.value < 0 ? <ArrowDownRight className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
                  {Math.abs(trend.value)}%
                </span>
              )}
              {(trend?.label || hint) && <span className="text-muted-foreground">{trend?.label || hint}</span>}
            </div>
          )}
        </div>
        {spark && spark.length > 1 && <Sparkline data={spark} color={toneMap.spark} />}
      </div>
    </>
  );

  const cls = cn(
    'group relative block rounded-xl border bg-card p-4 text-left shadow-surface transition-[border-color,box-shadow]',
    (href || onClick) && 'hover:border-primary-200 hover:shadow-raised focus-visible:shadow-raised'
  );
  if (href) return <Link href={href} className={cls}>{body}</Link>;
  if (onClick) return <button onClick={onClick} className={cn(cls, 'w-full')}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

export function Sparkline({ data, color = '#2C5494', width = 96, height = 32 }: { data: number[]; color?: string; width?: number; height?: number }) {
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const pts = data.map((d, i) => [(i / (data.length - 1)) * width, height - 3 - ((d - min) / range) * (height - 6)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${width},${height} L0,${height} Z`;
  const id = React.useId().replace(/:/g, '');
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="shrink-0" aria-hidden>
      <defs>
        <linearGradient id={`sg${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.18" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#sg${id})`} />
      <motion.path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
      />
    </svg>
  );
}

/* Empty or first-run state: says what goes here and offers the next step. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center rounded-xl border border-dashed bg-card/60 px-6 py-12 text-center', className)}>
      {Icon && (
        <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-muted">
          <Icon className="h-5 w-5 text-slate-500" />
        </span>
      )}
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* Section inside a long settings page; pairs with SectionNav for the sticky index. */
export function Section({
  id,
  title,
  description,
  actions,
  children,
  className,
}: {
  id: string;
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={cn('scroll-mt-24 rounded-xl border bg-card shadow-surface', className)}>
      <div className="flex items-start justify-between gap-4 border-b px-5 py-4">
        <div>
          <h3 className="text-[15px] font-semibold text-foreground">{title}</h3>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

/* Sticky in-page index for long editors; highlights the section in view. */
export function SectionNav({ items }: { items: { id: string; label: string; count?: number }[] }) {
  const [active, setActive] = React.useState(items[0]?.id);
  React.useEffect(() => {
    const obs = new IntersectionObserver(
      entries => {
        const vis = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: '-80px 0px -60% 0px' }
    );
    items.forEach(i => {
      const el = document.getElementById(i.id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, [items]);
  return (
    <nav className="sticky top-20 space-y-0.5" aria-label="On this page">
      {items.map(i => (
        <a
          key={i.id}
          href={`#${i.id}`}
          className={cn(
            'relative flex items-center justify-between rounded-md px-3 py-1.5 text-sm transition-colors',
            active === i.id ? 'bg-card font-medium text-foreground shadow-xs ring-1 ring-border' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {active === i.id && (
            <motion.span layoutId="cm-section-active" className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-secondary-500" />
          )}
          <span className="truncate">{i.label}</span>
          {i.count !== undefined && <span className="ml-2 text-xs tabular text-muted-foreground">{i.count}</span>}
        </a>
      ))}
    </nav>
  );
}
