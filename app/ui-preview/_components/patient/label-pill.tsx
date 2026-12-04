'use client';

import * as React from 'react';
import { StatusPill } from '../home-views';

/* Status label. Live mode passes the label's colour from board_columns (settings.labels); without one it falls back
   to the shared StatusPill styles. */
export function LabelPill({ value, color }: { value: string; color?: string }) {
  if (!color || !/^#[0-9a-f]{3,8}$/i.test(color)) return <StatusPill value={value} />;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-card px-2 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200">
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />
      {value}
    </span>
  );
}
