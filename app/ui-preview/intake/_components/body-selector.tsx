'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BODY_PARTS } from '../../_mock/patient';

type Shape = { id: string; el: 'rect' | 'ellipse'; a: number[] };
// a = rect [x, y, w, h, r] | ellipse [cx, cy, rx, ry]. Viewer's left = patient's right on the front view.
const FRONT: Shape[] = [
  { id: 'head', el: 'ellipse', a: [100, 40, 24, 28] },
  { id: 'neck', el: 'rect', a: [90, 66, 20, 16, 4] },
  { id: 'r-shoulder', el: 'ellipse', a: [62, 94, 15, 14] },
  { id: 'l-shoulder', el: 'ellipse', a: [138, 94, 15, 14] },
  { id: 'chest', el: 'rect', a: [74, 84, 52, 56, 10] },
  { id: 'abdomen', el: 'rect', a: [75, 142, 50, 48, 8] },
  { id: 'r-arm', el: 'rect', a: [42, 110, 18, 90, 9] },
  { id: 'l-arm', el: 'rect', a: [140, 110, 18, 90, 9] },
  { id: 'r-hand', el: 'ellipse', a: [51, 214, 11, 14] },
  { id: 'l-hand', el: 'ellipse', a: [149, 214, 11, 14] },
  { id: 'hips', el: 'rect', a: [73, 192, 54, 34, 10] },
  { id: 'r-knee', el: 'ellipse', a: [87, 298, 14, 14] },
  { id: 'l-knee', el: 'ellipse', a: [113, 298, 14, 14] },
  { id: 'r-foot', el: 'ellipse', a: [86, 398, 15, 9] },
  { id: 'l-foot', el: 'ellipse', a: [114, 398, 15, 9] },
];
const FRONT_BASE: Shape[] = [
  { id: 'thigh-r', el: 'rect', a: [75, 226, 24, 62, 10] },
  { id: 'thigh-l', el: 'rect', a: [101, 226, 24, 62, 10] },
  { id: 'shin-r', el: 'rect', a: [77, 310, 20, 80, 9] },
  { id: 'shin-l', el: 'rect', a: [103, 310, 20, 80, 9] },
];
const BACK: Shape[] = [
  { id: 'b-head', el: 'ellipse', a: [100, 40, 24, 28] },
  { id: 'b-neck', el: 'rect', a: [90, 66, 20, 16, 4] },
  { id: 'b-l-shoulder', el: 'rect', a: [74, 84, 25, 36, 8] },
  { id: 'b-r-shoulder', el: 'rect', a: [101, 84, 25, 36, 8] },
  { id: 'upper-back', el: 'rect', a: [74, 122, 52, 30, 6] },
  { id: 'lower-back', el: 'rect', a: [75, 154, 50, 36, 8] },
  { id: 'glutes', el: 'rect', a: [73, 192, 54, 34, 10] },
  { id: 'l-ham', el: 'rect', a: [75, 228, 24, 66, 10] },
  { id: 'r-ham', el: 'rect', a: [101, 228, 24, 66, 10] },
  { id: 'l-calf', el: 'rect', a: [77, 306, 20, 78, 9] },
  { id: 'r-calf', el: 'rect', a: [103, 306, 20, 78, 9] },
];
const BACK_BASE: Shape[] = [
  { id: 'arm-l', el: 'rect', a: [42, 96, 18, 104, 9] },
  { id: 'arm-r', el: 'rect', a: [140, 96, 18, 104, 9] },
  { id: 'hand-l', el: 'ellipse', a: [51, 214, 11, 14] },
  { id: 'hand-r', el: 'ellipse', a: [149, 214, 11, 14] },
  { id: 'foot-l', el: 'ellipse', a: [86, 396, 15, 9] },
  { id: 'foot-r', el: 'ellipse', a: [114, 396, 15, 9] },
];

function draw(s: Shape, props: React.SVGProps<SVGElement>) {
  return s.el === 'ellipse'
    ? <ellipse key={s.id} cx={s.a[0]} cy={s.a[1]} rx={s.a[2]} ry={s.a[3]} {...(props as React.SVGProps<SVGEllipseElement>)} />
    : <rect key={s.id} x={s.a[0]} y={s.a[1]} width={s.a[2]} height={s.a[3]} rx={s.a[4]} {...(props as React.SVGProps<SVGRectElement>)} />;
}

export function BodySelector({ value, onChange, t }: { value: string[]; onChange: (v: string[]) => void; t: (s: string) => string }) {
  const [view, setView] = React.useState<'front' | 'back'>('front');
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter(x => x !== id) : [...value, id]);
  const shapes = view === 'front' ? FRONT : BACK;
  const base = view === 'front' ? FRONT_BASE : BACK_BASE;
  const label = (id: string) => BODY_PARTS.find(b => b.id === id)?.label || id;

  return (
    <div>
      <div className="mb-3 inline-flex rounded-lg bg-muted p-1 ring-1 ring-inset ring-border/60" role="tablist">
        {(['front', 'back'] as const).map(v => (
          <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} className={cn('rounded-md px-4 py-1.5 text-sm font-medium', view === v ? 'bg-card shadow-surface' : 'text-muted-foreground')}>
            {v === 'front' ? t('Front') : t('Back view')}
            <span className="ml-1.5 tabular text-xs text-muted-foreground">{value.filter(id => BODY_PARTS.find(b => b.id === id)?.view === v).length || ''}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <svg viewBox="0 0 200 420" className="h-[360px] w-auto shrink-0" role="group" aria-label={`Body, ${view} view`}>
          <g className="fill-slate-100 stroke-slate-300" strokeWidth={1.2}>{base.map(s => draw(s, {}))}</g>
          {shapes.map(s => {
            const on = value.includes(s.id);
            return draw(s, {
              role: 'button',
              tabIndex: 0,
              'aria-pressed': on,
              'aria-label': label(s.id),
              onClick: () => toggle(s.id),
              onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(s.id); } },
              className: cn('cursor-pointer stroke-[1.2] outline-none transition-colors focus-visible:stroke-blue-600 focus-visible:stroke-[2.5]', on ? 'fill-rose-400 stroke-rose-600' : 'fill-slate-100 stroke-slate-300 hover:fill-rose-100'),
            } as React.SVGProps<SVGElement>);
          })}
          <text x="100" y="416" textAnchor="middle" className="fill-slate-400 text-[9px]">{view === 'front' ? 'R                                   L' : 'L                                   R'}</text>
        </svg>
        <div className="w-full">
          <p className="mb-2 text-xs font-medium text-slate-600">{t('Selected areas')}</p>
          {value.length === 0 ? (
            <p className="text-sm text-muted-foreground">—</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {value.map(id => (
                <span key={id} className="inline-flex items-center gap-1 rounded-full bg-rose-50 py-1 pl-3 pr-1 text-sm text-rose-800 ring-1 ring-inset ring-rose-600/20">
                  {label(id)}
                  <button type="button" onClick={() => toggle(id)} className="rounded-full p-0.5 hover:bg-rose-100" aria-label={`Remove ${label(id)}`}><X className="h-3.5 w-3.5" /></button>
                </span>
              ))}
            </div>
          )}
          <div className="mt-4 grid grid-cols-2 gap-1.5">
            {BODY_PARTS.filter(b => b.view === view).map(b => (
              <button key={b.id} type="button" onClick={() => toggle(b.id)} aria-pressed={value.includes(b.id)} className={cn('rounded-md border px-2 py-1.5 text-left text-xs', value.includes(b.id) ? 'border-rose-300 bg-rose-50 text-rose-800' : 'hover:bg-muted')}>
                {b.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
