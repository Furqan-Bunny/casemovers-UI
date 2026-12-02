'use client';

import { useEffect, useState } from 'react';
import { FileCell } from '@/components/dashboard/file-cell';

import { Loader } from '@/components/ui/loader';
export interface SubitemColumnMeta {
  id: string;     // original subitem column id
  title: string;
  type: string;
}

interface SubitemColumnValue {
  id: string;
  text?: string;
  value?: string;
  type?: string;
  display_value?: string;
}

interface Subitem {
  id: string;
  name: string;
  column_values: SubitemColumnValue[];
  /** Files behind a mirror column, resolved by the server: columnId -> files. */
  _mirrorFiles?: Record<string, { assetId: string; name: string; mirrorItemId: string; mirrorColumnId: string }[]>;
}

interface SubitemFilterRule {
  columnId: string;   // original subitem column id
  operator: string;
  value?: string;
}

interface SubitemRowsProps {
  itemId: string;
  clientId?: string | null;
  columns: SubitemColumnMeta[];   // the visible subitem columns to show
  colSpan: number;                // parent table column count (for the wrapper <td>)
  filter?: SubitemFilterRule[];   // show only subitems matching these (e.g. Bill not empty)
}

// Text/file value of a subitem column, used for filtering.
function subitemCellText(sub: Subitem, columnId: string): string {
  const cv = sub.column_values.find(c => c.id === columnId);
  if (!cv) return '';
  if (cv.type === 'file') {
    if (cv.value && cv.value !== 'null') {
      try {
        const p = JSON.parse(cv.value);
        if (Array.isArray(p?.files) && p.files.length > 0) return p.files.map((f: any) => f.name).join(', ');
      } catch { /* not a file value */ }
    }
    return '';
  }
  return (cv.display_value || cv.text || '').trim();
}

function subitemMatchesRule(sub: Subitem, rule: SubitemFilterRule): boolean {
  const val = subitemCellText(sub, rule.columnId).toLowerCase();
  const target = (rule.value || '').toLowerCase();
  switch (rule.operator) {
    case 'is_empty': return val === '';
    case 'is_not_empty': return val !== '';
    case 'equals': return val === target;
    case 'not_equals': return val !== target;
    case 'contains': return val.includes(target);
    case 'not_contains': return !val.includes(target);
    default: return true;   // operators we don't evaluate per-subitem (dates/numbers) don't hide rows
  }
}

// Lazy-loaded nested table of a parent item's subitems (Monday-style). Rendered inside
// a single <tr><td colSpan> so it spans the parent board table.
export function SubitemRows({ itemId, clientId, columns, colSpan, filter }: SubitemRowsProps) {
  const [subitems, setSubitems] = useState<Subitem[] | null>(null);
  const [fileMirrorColumns, setFileMirrorColumns] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const params = new URLSearchParams();
        if (clientId) params.set('clientId', clientId);
        const url = `/api/stakeholder/items/${itemId}/subitems${params.toString() ? `?${params.toString()}` : ''}`;
        const res = await fetch(url, { credentials: 'include' });
        if (!res.ok) throw new Error('Failed to load subitems');
        const data = await res.json();
        if (!cancelled) {
          setSubitems(data.subitems || []);
          setFileMirrorColumns(data.fileMirrorColumns || []);
        }
      } catch (e: any) {
        if (!cancelled) setError(e.message || 'Failed to load subitems');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [itemId, clientId]);

  const renderCell = (sub: Subitem, col: SubitemColumnMeta) => {
    const cv = sub.column_values.find(c => c.id === col.id);
    if (col.type === 'file') {
      let files: any[] = [];
      if (cv?.value && cv.value !== 'null') {
        try { files = JSON.parse(cv.value)?.files || []; } catch { files = []; }
      }
      if (files.length === 0) return <span className="text-gray-400">-</span>;
      return <FileCell itemId={String(sub.id)} columnId={col.id} files={files} canManage={false} onChanged={() => {}} />;
    }
    // A mirror of a file column: show its files as downloads, never the protected Monday URLs.
    if (fileMirrorColumns.includes(col.id)) {
      const files = sub._mirrorFiles?.[col.id] || [];
      if (files.length === 0) return <span className="text-gray-400">-</span>;
      return <FileCell itemId={String(sub.id)} columnId={col.id} files={files} canManage={false} onChanged={() => {}} />;
    }
    const text = cv?.display_value || cv?.text || '';
    return text && text !== 'null' ? text : <span className="text-gray-400">-</span>;
  };

  // Show only subitems matching the board's subitem filter (e.g. only those whose
  // Bill is not empty), so the nested view stays consistent with the filtered board.
  const visibleSubitems = (subitems || []).filter(
    sub => !filter || filter.length === 0 || filter.every(rule => subitemMatchesRule(sub, rule))
  );

  return (
    <tr className="bg-gray-50/60">
      <td colSpan={colSpan} className="px-4 py-3">
        <div className="ml-6 border-l-2 border-gray-200 pl-4">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-gray-500 py-2">
              <Loader className="h-4 w-4" /> Loading subitems…
            </div>
          ) : error ? (
            <p className="text-sm text-red-500 py-2">{error}</p>
          ) : visibleSubitems.length === 0 ? (
            <p className="text-sm text-gray-400 py-2">No matching subitems.</p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-gray-200 bg-white">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium text-gray-600">Subitem</th>
                    {columns.map(col => (
                      <th key={col.id} className="px-3 py-2 text-left font-medium text-gray-600 whitespace-nowrap">{col.title}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {visibleSubitems.map(sub => (
                    <tr key={sub.id}>
                      <td className="px-3 py-2 font-medium text-gray-800 whitespace-nowrap">{sub.name}</td>
                      {columns.map(col => (
                        <td key={col.id} className="px-3 py-2 text-gray-700">{renderCell(sub, col)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </td>
    </tr>
  );
}
