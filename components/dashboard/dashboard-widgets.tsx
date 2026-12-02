'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { Responsive, WidthProvider } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import { csrfHeaders } from '@/lib/csrf';
import { applyFieldFormat } from '@/lib/format-field';
import { buildWidgetDataCacheKey } from '@/lib/widgets/widget-cache-key';
import { useAuth } from '@/contexts/auth-context';
import {
  GRID_BREAKPOINTS, GRID_COLS_BY_BREAKPOINT, GRID_MARGIN, ROW_HEIGHT, buildGridLayout, layoutItemsToMap, widthToSize,
  type GridItem, type LayoutMap,
} from '@/lib/widgets/grid-layout';
import type { DashboardWidget, WidgetsConfig, WidgetMetricResult, WidgetAggregation, FieldFormatConfig } from '@/lib/types/dashboard';
import { FileCell } from '@/components/dashboard/file-cell';
import { downloadFilesAsZip } from '@/lib/bulk-download';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { ExportButton } from '@/components/dashboard/export-dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import {
  User,
  FileText,
  Briefcase,
  Building2,
  DollarSign,
  Heart,
  Activity,
  Shield,
  Clock,
  Hash,
  Layers,
  MapPin,
  Pencil,
  Save,
  X,
  Move,
  RotateCcw,
  ExternalLink,
  DownloadCloud
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip
} from 'recharts';

import { Loader } from '@/components/ui/loader';
// Widget types are shared with the admin editor and the data route (lib/types/dashboard.ts).
// Layout override map saved per company: widgetId -> { x, y, w, h }
type WidgetLayoutMap = LayoutMap;

interface DashboardWidgetsProps {
  config?: WidgetsConfig;
  clientId?: string | null;
  slot?: number;
}

const ICON_MAP: Record<string, any> = {
  'user': User,
  'file-text': FileText,
  'briefcase': Briefcase,
  'building2': Building2,
  'dollar-sign': DollarSign,
  'heart': Heart,
  'activity': Activity,
  'shield': Shield,
  'clock': Clock,
  'hash': Hash,
  'layers': Layers,
  'mail': MapPin,
};

const COLOR_MAP: Record<string, { bg: string; text: string; accent: string }> = {
  blue: { bg: 'bg-blue-50', text: 'text-blue-700', accent: 'border-blue-200' },
  purple: { bg: 'bg-purple-50', text: 'text-purple-700', accent: 'border-purple-200' },
  amber: { bg: 'bg-amber-50', text: 'text-amber-700', accent: 'border-amber-200' },
  teal: { bg: 'bg-teal-50', text: 'text-teal-700', accent: 'border-teal-200' },
  green: { bg: 'bg-green-50', text: 'text-green-700', accent: 'border-green-200' },
  red: { bg: 'bg-red-50', text: 'text-red-700', accent: 'border-red-200' },
  orange: { bg: 'bg-orange-50', text: 'text-orange-700', accent: 'border-orange-200' },
  indigo: { bg: 'bg-indigo-50', text: 'text-indigo-700', accent: 'border-indigo-200' },
};

const CHART_COLORS = ['#6366f1', '#8b5cf6', '#a78bfa', '#c4b5fd', '#ddd6fe', '#ede9fe'];

// Shared fetch cache so multiple slot instances don't duplicate API calls. The server resolves
// widget definitions (board, columns, filters, aggregation) from the admin-saved configuration,
// so only widget IDS are sent. The cache key still hashes the full definitions so an admin edit
// busts the cache immediately instead of after 5 minutes.
//
// Widgets are fetched ONE REQUEST PER BOARD, in parallel, and each card renders as soon as its
// board's request returns. A single request for every widget made all cards wait for the
// slowest board (a large board paginates for many seconds), so fast cards sat on skeletons.
const WIDGET_CACHE_TTL_MS = 5 * 60 * 1000;
const WIDGET_FAILURE_TTL_MS = 30 * 1000;
type WidgetFetchEntry = {
  promise: Promise<Record<string, any>> | null;
  result: Record<string, any> | null;
  time: number;
  ttl: number;
};
const widgetFetchCache = new Map<string, WidgetFetchEntry>();

/** The widgets grouped by source board, in first-seen order. */
function groupWidgetsByBoard(widgets: DashboardWidget[]): DashboardWidget[][] {
  const groups = new Map<string, DashboardWidget[]>();
  for (const w of widgets) {
    const slug = w.boardSlug || '';
    if (!groups.has(slug)) groups.set(slug, []);
    groups.get(slug)!.push(w);
  }
  return Array.from(groups.values());
}

function fetchWidgetGroup(
  widgets: DashboardWidget[], clientId?: string | null, userScope?: string | null, force = false,
): Promise<Record<string, any>> {
  const key = buildWidgetDataCacheKey(widgets, clientId, null, userScope);
  const entry = widgetFetchCache.get(key);
  if (!force && entry?.result && entry.time && (Date.now() - entry.time < entry.ttl)) {
    return Promise.resolve(entry.result);
  }
  if (entry?.promise) return entry.promise;

  const next: WidgetFetchEntry = { promise: null, result: null, time: 0, ttl: WIDGET_CACHE_TTL_MS };
  widgetFetchCache.set(key, next);
  const widgetIds = widgets.map(w => w.id);
  next.promise = fetch('/api/stakeholder/widgets/data', {
    method: 'POST',
    credentials: 'include',
    headers: csrfHeaders({ 'Content-Type': 'application/json' }),
    // `refresh` skips the server's short result cache (the user pressed refresh or edited a row).
    body: JSON.stringify({ widgetIds, ...(clientId ? { clientId } : {}), ...(force ? { refresh: true } : {}) })
  })
    .then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then(result => {
      next.result = result.data || {};
      next.ttl = WIDGET_CACHE_TTL_MS;
      return next.result!;
    })
    .catch(err => {
      // Remember the failure only briefly so a transient error is retried soon, not in 5 minutes.
      console.warn('[Widgets] data request failed:', err?.message || err);
      next.result = {};
      next.ttl = WIDGET_FAILURE_TTL_MS;
      return next.result;
    })
    .finally(() => {
      next.time = Date.now();
      next.promise = null;
    });

  return next.promise;
}

/**
 * Fetch every widget's data, one request per board. `onGroup` receives each board's results as
 * soon as they arrive; the returned promise settles when all boards are done.
 */
function fetchWidgetDataProgressive(
  widgets: DashboardWidget[],
  clientId: string | null | undefined,
  userScope: string | null | undefined,
  force: boolean,
  onGroup: (ids: string[], data: Record<string, any>) => void,
): Promise<void> {
  return Promise.all(groupWidgetsByBoard(widgets).map(group =>
    fetchWidgetGroup(group, clientId, userScope, force).then(data => onGroup(group.map(w => w.id), data)),
  )).then(() => undefined);
}

function invalidateWidgetCache() {
  widgetFetchCache.clear();
}

const AGGREGATION_LABEL: Record<WidgetAggregation, string> = {
  count: 'Count', sum: 'Sum', avg: 'Average', min: 'Minimum', max: 'Maximum',
};

// Plain-language explanations for server error codes (shown as a tooltip on the card).
const WIDGET_ERROR_TEXT: Record<string, string> = {
  column_not_found: 'The configured column was not found on the board.',
  column_not_numeric: 'The configured column is not a numeric column, so it cannot be aggregated.',
  column_not_visible: 'The configured column is not visible on this dashboard.',
  no_numeric_values: 'None of the matching rows have a numeric value in this column.',
  board_not_found: 'The board for this widget is not available.',
  unknown_widget: 'This widget is not part of your dashboard configuration.',
  invalid_widget_config: 'This widget is not configured correctly.',
};

// Format a metric value for display. An admin `valueFormat` wins; otherwise counts stay plain
// (as before) and sums/averages get thousands separators with up to two decimals.
function formatMetricValue(value: number, aggregation: WidgetAggregation, format?: FieldFormatConfig | null): string {
  if (format && format.type && format.type !== 'auto' && format.type !== 'text') {
    return applyFieldFormat(String(value), format);
  }
  const text = aggregation === 'count' ? String(value) : value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return applyFieldFormat(text, format);
}

// Individual widget components that accept data.
// Metric card: a count, or a sum/avg/min/max of a numeric column (server-computed).
function MetricWidget({ widget, data, clientId }: { widget: DashboardWidget; data: any; clientId?: string | null }) {
  const [drillOpen, setDrillOpen] = useState(false);
  const color = COLOR_MAP[widget.color] || COLOR_MAP.blue;
  const Icon = ICON_MAP[widget.icon] || Hash;
  const result = (data || {}) as Partial<WidgetMetricResult> & { error?: string };
  const aggregation: WidgetAggregation = widget.aggregation || result.aggregation || 'count';
  // Legacy `{ count }` responses carry no `value`; a count card reads the same either way.
  const rawValue = result.value ?? (aggregation === 'count' ? result.count : null);
  const hasValue = typeof rawValue === 'number' && Number.isFinite(rawValue);
  const unavailable = !hasValue && !!result.error;
  const display = data == null
    ? '-'
    : unavailable
      ? 'Not available'
      : hasValue ? formatMetricValue(rawValue as number, aggregation, widget.valueFormat) : '-';
  const errorText = result.error ? (WIDGET_ERROR_TEXT[result.error] || 'This value is not available.') : '';
  const columnName = result.columnTitle || widget.aggregateColumnId || '';
  const itemCount = typeof result.count === 'number' ? result.count : null;
  const caption = aggregation === 'count'
    ? ''
    : `${AGGREGATION_LABEL[aggregation]} of ${columnName}${itemCount !== null ? ` · ${itemCount.toLocaleString()} item${itemCount === 1 ? '' : 's'}` : ''}`;
  const skipped = typeof result.skipped === 'number' ? result.skipped : 0;
  const sizeClass = display.length > 14 ? 'text-lg' : display.length > 9 ? 'text-2xl' : 'text-3xl';
  // Admin opt-in: the card opens the rows behind the number (server-filtered, audited).
  const canDrill = !!widget.drillthrough && hasValue;
  const tooltip = [
    errorText,
    result.truncated ? 'Partial result: the board has more rows than could be loaded.' : '',
    hasValue && display !== String(rawValue) ? `Exact value: ${rawValue}` : '',
  ].filter(Boolean).join(' ');

  return (
    <>
    <Card
      className={`border ${color.accent}${canDrill ? ' cursor-pointer hover:shadow-md transition-shadow' : ''}`}
      role={canDrill ? 'button' : undefined}
      tabIndex={canDrill ? 0 : undefined}
      title={canDrill ? 'Click to see the rows behind this number' : undefined}
      onClick={canDrill ? () => setDrillOpen(true) : undefined}
      onKeyDown={canDrill ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setDrillOpen(true); } } : undefined}
    >
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-gray-500 truncate" title={widget.title}>{widget.title || 'Untitled'}</p>
            <p
              className={`${unavailable ? 'text-base text-gray-400 italic' : `${sizeClass} font-bold`} mt-1 tabular-nums truncate`}
              title={tooltip || undefined}
            >
              {display}
              {result.truncated && hasValue && (
                <span className="text-amber-600 text-sm font-normal ml-1" title="Partial result">*</span>
              )}
            </p>
            {(caption || skipped > 0) && (
              <p
                className="text-xs text-gray-400 mt-0.5 truncate"
                title={skipped > 0 ? `${skipped.toLocaleString()} row(s) without a numeric value were skipped` : undefined}
              >
                {caption}
                {skipped > 0 && (
                  <span className="text-amber-600">{caption ? ' · ' : ''}{skipped.toLocaleString()} skipped</span>
                )}
              </p>
            )}
          </div>
          <div className={`p-3 rounded-full shrink-0 ${color.bg}`}>
            <Icon className={`h-6 w-6 ${color.text}`} />
          </div>
        </div>
      </CardContent>
    </Card>
    {/* Rendered beside the card, not inside it: a portaled dialog's clicks bubble to React
        parents, so an in-card dialog could never be closed by its overlay. */}
    {canDrill && (
      <MetricDrillthroughDialog widget={widget} open={drillOpen} onOpenChange={setDrillOpen} clientId={clientId} />
    )}
    </>
  );
}

// Drill-through: the rows behind a metric card. The server re-applies security and widget
// filters, honours the column allowlist and audits the access like a list widget. Fetched on
// open and never cached — the shared dashboard cache holds aggregates only.
function MetricDrillthroughDialog({ widget, open, onOpenChange, clientId }: {
  widget: DashboardWidget; open: boolean; onOpenChange: (open: boolean) => void; clientId?: string | null;
}) {
  const [state, setState] = useState<{ loading: boolean; error: string | null; result: any | null }>({ loading: false, error: null, result: null });
  const pathname = usePathname();
  const dashboardBase = pathname?.match(/^\/dashboard\/[^/]+/)?.[0] || '';

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setState({ loading: true, error: null, result: null });
    fetch('/api/stakeholder/widgets/data', {
      method: 'POST',
      credentials: 'include',
      headers: csrfHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ drilldownWidgetId: widget.id, ...(clientId ? { clientId } : {}) }),
    })
      .then(async res => {
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.error || `HTTP ${res.status}`);
        return body?.drillthrough || null;
      })
      .then(result => { if (!cancelled) setState({ loading: false, error: null, result }); })
      .catch(err => { if (!cancelled) setState({ loading: false, error: err?.message || 'Could not load the rows.', result: null }); });
    return () => { cancelled = true; };
  }, [open, widget.id, clientId]);

  const result = state.result;
  const items: any[] = result?.items || [];
  const cols: any[] = Array.isArray(result?.displayColumnsMeta) ? result.displayColumnsMeta : [];
  const aggregation: WidgetAggregation = result?.aggregation || widget.aggregation || 'count';
  const isAggregate = aggregation !== 'count';
  const linkClientId = result?.clientId || clientId;
  const total: number = typeof result?.total === 'number' ? result.total : items.length;
  const skipped: number = typeof result?.skipped === 'number' ? result.skipped : 0;
  const caption = !result
    ? 'The rows behind this number.'
    : isAggregate
      ? `${AGGREGATION_LABEL[aggregation]} of ${result.columnTitle || widget.aggregateColumnId || 'column'} · ${total.toLocaleString()} item${total === 1 ? '' : 's'}${skipped > 0 ? ` · ${skipped.toLocaleString()} skipped (no numeric value)` : ''}`
      : `${total.toLocaleString()} item${total === 1 ? '' : 's'}`;
  // Present only when the admin enabled export on the widget's board (see the widgets route).
  const exportInfo = result?.export;
  const exportColumns = exportInfo
    ? (exportInfo.columnIds as string[])
        .map((id) => cols.find((c: any) => c.id === id))
        .filter(Boolean)
        .map((c: any) => ({ id: c.id, title: c.title, type: c.type }))
    : [];
  const exportItems = useMemo(
    () => (Array.isArray(exportInfo?.itemIds) ? exportInfo.itemIds.map((id: string) => ({ id })) : []),
    [exportInfo],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col">
        <div className="flex items-start justify-between gap-3">
          <DialogHeader className="min-w-0">
            <DialogTitle>{widget.title || 'Items'}</DialogTitle>
            <DialogDescription>{caption}</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 shrink-0">
            {exportInfo && exportItems.length > 0 && (
              <ExportButton
                boardSlug={exportInfo.boardSlug}
                boardName={widget.title || 'Items'}
                columns={exportColumns}
                exportConfig={exportInfo.config}
                items={exportItems}
                clientId={exportInfo.clientId}
                nameColumnLabel="Name"
              />
            )}
            <DialogClose asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Close">
                <X className="h-4 w-4" />
              </Button>
            </DialogClose>
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto">
          {state.loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-gray-500">
              <Loader className="h-4 w-4" /> Loading rows…
            </div>
          ) : state.error ? (
            <p className="text-sm text-red-600 py-4">{state.error}</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-6">No items</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b">
                  <th className="text-left text-xs font-medium text-gray-500 pb-1.5 pr-2">Name</th>
                  {cols.map((col: any) => (
                    <th key={col.id} className="text-left text-xs font-medium text-gray-500 pb-1.5 px-2">{col.title}</th>
                  ))}
                  {isAggregate && <th className="w-16" />}
                </tr>
              </thead>
              <tbody>
                {items.map((item: any, i: number) => (
                  <tr key={item.mondayItemId ?? i} className={`border-b last:border-0${item.numeric === false ? ' text-gray-400' : ''}`}>
                    <td className="py-1.5 pr-2 font-medium truncate max-w-[260px] min-w-[150px]">
                      {dashboardBase && item.id ? (
                        <a
                          href={`${dashboardBase}/patients/${item.id}${linkClientId ? `?clientId=${linkClientId}` : ''}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:underline"
                        >
                          {item.name}
                        </a>
                      ) : item.name}
                    </td>
                    {cols.map((col: any) => (
                      col.type === 'file' ? (
                        <td key={col.id} className="py-1.5 px-2 text-gray-600 align-top">
                          <div className="max-w-[200px] min-w-0">
                            <FileCell
                              itemId={String(item.mondayItemId ?? item.id)}
                              columnId={col.id}
                              files={item.fileColumns?.[col.id] || []}
                              canManage={false}
                            />
                          </div>
                        </td>
                      ) : (
                        <td key={col.id} className="py-1.5 px-2 text-gray-600 truncate max-w-[160px]">
                          {(() => {
                            const val = (item.columnValues?.[col.id] || '').trim();
                            if (/^https?:\/\//i.test(val)) {
                              return (
                                <a href={val} target="_blank" rel="noopener noreferrer" title={val}
                                  className="text-purple-600 hover:text-purple-800 underline text-sm inline-flex items-center gap-1 min-w-0">
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                  <span className="truncate">Open</span>
                                </a>
                              );
                            }
                            const shown = applyFieldFormat(val, col.format);
                            return <span title={shown !== val ? val : undefined}>{shown || '-'}</span>;
                          })()}
                        </td>
                      )
                    ))}
                    {isAggregate && (
                      <td className="py-1.5 pl-2 text-right">
                        {item.numeric === false && (
                          <span className="text-[10px] text-amber-600 border border-amber-300 rounded px-1" title="No numeric value in the aggregated column, so this row is not included in the result">skipped</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {result && (total > items.length || result.truncated) && (
          <p className="text-xs text-gray-400">
            {total > items.length ? `Showing the first ${items.length.toLocaleString()} of ${total.toLocaleString()} rows. ` : ''}
            {result.truncated ? <span className="text-amber-600">Partial result: the board has more rows than could be loaded.</span> : null}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ListWidget({ widget, data, onRefresh, clientId }: { widget: DashboardWidget; data: any; onRefresh?: () => void; clientId?: string | null }) {
  const color = COLOR_MAP[widget.color] || COLOR_MAP.blue;
  const Icon = ICON_MAP[widget.icon] || Hash;
  const items = data?.items || [];
  const sourceColumn = data?.sourceColumn;
  const rawDisplayColumnsMeta = data?.displayColumnsMeta;
  // Column model: server meta (id/title/type plus the admin's label/format) merged with the
  // widget's own columnConfigs as a fallback for responses from an older server build.
  const displayColumnsMeta = useMemo(() => {
    if (!Array.isArray(rawDisplayColumnsMeta) || rawDisplayColumnsMeta.length === 0) return rawDisplayColumnsMeta as any[] | undefined;
    return rawDisplayColumnsMeta.map((c: any) => {
      const cfg = widget.columnConfigs?.[c.id];
      return { ...c, title: cfg?.label?.trim() || c.title, format: c.format ?? cfg?.format };
    });
  }, [rawDisplayColumnsMeta, widget.columnConfigs]);
  const pathname = usePathname();

  // Prefer this widget's OWN board client (sent by the API) over the shared dashboard
  // clientId, so a cross-client widget (e.g. OneTree on a Sport-Ortho-default dashboard)
  // links patients with the RIGHT clientId — otherwise the detail page 404s.
  const linkClientId = data?.clientId || clientId;

  // Extract dashboard base path (e.g. /dashboard/company-admin) for patient links
  const dashboardBase = pathname?.match(/^\/dashboard\/[^/]+/)?.[0] || '';

  const [editingItem, setEditingItem] = useState<any>(null);
  const [editValues, setEditValues] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadingRowId, setDownloadingRowId] = useState<string | null>(null);

  // Does this widget surface any file columns? (file-mirror columns are reported as
  // type 'file' by the server, so this covers Ride Receipt AND Appt Note / Demo Sheet.)
  const hasFileColumns = (displayColumnsMeta || []).some((c: any) => c.type === 'file');

  // Collect every downloadable file on an item as bulk-download entries. Mirror files
  // carry mirrorItemId/mirrorColumnId so the server authorizes them via the parent row.
  const collectItemFiles = (item: any): { assetId: string; itemId: string; mirrorItemId?: string; mirrorColumnId?: string }[] => {
    const out: { assetId: string; itemId: string; mirrorItemId?: string; mirrorColumnId?: string }[] = [];
    const parentId = String(item.mondayItemId ?? item.id);
    const fc = item.fileColumns || {};
    for (const colId of Object.keys(fc)) {
      for (const f of (fc[colId] || [])) {
        const entry: any = { assetId: String(f.assetId), itemId: parentId };
        if (f.mirrorItemId && f.mirrorColumnId) {
          entry.mirrorItemId = String(f.mirrorItemId);
          entry.mirrorColumnId = String(f.mirrorColumnId);
        }
        out.push(entry);
      }
    }
    return out;
  };

  const allWidgetFiles = useMemo(
    () => (hasFileColumns ? items.flatMap((it: any) => collectItemFiles(it)) : []),
    [items, hasFileColumns] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const handleDownloadAllWidget = async () => {
    if (allWidgetFiles.length === 0) return;
    setDownloadingAll(true);
    try {
      await downloadFilesAsZip(allWidgetFiles);
    } catch (err: any) {
      toast.error(err.message || 'Failed to download files');
    } finally {
      setDownloadingAll(false);
    }
  };

  const handleDownloadRow = async (item: any) => {
    const rowFiles = collectItemFiles(item);
    if (rowFiles.length === 0) return;
    const id = String(item.mondayItemId ?? item.id);
    setDownloadingRowId(id);
    try {
      await downloadFilesAsZip(rowFiles);
    } catch (err: any) {
      toast.error(err.message || 'Failed to download files');
    } finally {
      setDownloadingRowId(null);
    }
  };

  // Clear refreshing state when new data arrives
  useEffect(() => {
    if (isRefreshing) setIsRefreshing(false);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const editableColumnsMeta = data?.editableColumnsMeta || [];
  // Determine which columns to edit: editableColumns if set, else fall back to sourceColumnId
  const effectiveEditColumns: { id: string; title: string; type: string; settings_str?: string }[] =
    editableColumnsMeta.length > 0
      ? editableColumnsMeta
      : sourceColumn
        ? [sourceColumn]
        : [];

  const getOptionsForColumn = (col: { type: string; settings_str?: string }): { label: string; value: string }[] => {
    if (!col?.settings_str) return [];
    try {
      const settings = JSON.parse(col.settings_str);
      if (col.type === 'color' || col.type === 'status') {
        const labels = settings.labels || {};
        return Object.entries(labels)
          .filter(([, v]) => v && typeof v === 'string')
          .map(([, v]) => ({ label: v as string, value: v as string }));
      }
      if (col.type === 'dropdown') {
        const labels = settings.labels || [];
        return labels.map((l: any) => ({ label: l.name, value: l.name }));
      }
    } catch {}
    return [];
  };

  const handleItemClick = (item: any) => {
    setEditingItem(item);
    const values: Record<string, string> = {};
    for (const col of effectiveEditColumns) {
      // Try to get value from columnValues (display columns data), then from status (legacy)
      let currentVal = item.columnValues?.[col.id] || '';
      if (!currentVal && col.id === widget.sourceColumnId) {
        currentVal = item.status !== 'N/A' ? (item.status || '') : '';
      }
      if (col.type === 'checkbox') {
        // Server now sends "Yes"/"No"; keep legacy 'v'/'true' for safety.
        const checked = currentVal === 'Yes' || currentVal === 'true' || currentVal === 'v';
        values[col.id] = checked ? 'true' : 'false';
      } else {
        values[col.id] = currentVal;
      }
    }
    setEditValues(values);
  };

  const handleSave = async () => {
    if (!editingItem || effectiveEditColumns.length === 0) return;
    setIsSaving(true);
    try {
      const columnValuesToSend: Record<string, string> = {};
      for (const col of effectiveEditColumns) {
        columnValuesToSend[col.id] = editValues[col.id] || '';
      }
      // Edit the REAL Monday item — `id` may be remapped to a linked patient id
      // (for navigation), so prefer mondayItemId when present.
      const editItemId = editingItem.mondayItemId || editingItem.id;
      const res = await fetch(`/api/stakeholder/items/${editItemId}`, {
        method: 'PUT',
        credentials: 'include',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          boardSlug: widget.boardSlug,
          columnValues: columnValuesToSend
        })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to update');
      }
      toast.success('Updated successfully');
      setEditingItem(null);
      setIsSaving(false);
      // Show refreshing loader and delay refresh to give Monday.com time to process
      setIsRefreshing(true);
      setTimeout(() => onRefresh?.(), 1500);
      return;
    } catch (err: any) {
      toast.error(err.message || 'Failed to update');
    } finally {
      setIsSaving(false);
    }
  };

  const renderEditInputForColumn = (col: { id: string; type: string; settings_str?: string }) => {
    const value = editValues[col.id] || '';
    const setValue = (v: string) => setEditValues(prev => ({ ...prev, [col.id]: v }));

    if (col.type === 'dropdown' || col.type === 'color' || col.type === 'status') {
      const options = getOptionsForColumn(col);
      if (options.length > 0) {
        return (
          <Select value={value} onValueChange={setValue}>
            <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
            <SelectContent>
              {options.map(opt => (
                <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      }
    }
    if (col.type === 'checkbox') {
      return (
        <Select value={value} onValueChange={setValue}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="true">Yes</SelectItem>
            <SelectItem value="false">No</SelectItem>
          </SelectContent>
        </Select>
      );
    }
    if (col.type === 'date') {
      return <Input type="date" value={value} onChange={e => setValue(e.target.value)} />;
    }
    return <Input type="text" value={value} onChange={e => setValue(e.target.value)} />;
  };

  return (
    <Card className={`border ${color.accent}`}>
      <CardHeader className="pb-2 pt-4 px-4">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Icon className={`h-4 w-4 ${color.text}`} />
            {widget.title || 'Untitled'}
            {data?.total != null && (
              <span className="text-xs text-gray-400 font-normal">
                ({items.length}{data.total > items.length ? ` of ${data.total}` : ''})
              </span>
            )}
          </CardTitle>
          {hasFileColumns && allWidgetFiles.length > 0 && (
            <button
              type="button"
              onClick={handleDownloadAllWidget}
              disabled={downloadingAll}
              title="Download all files in this widget as a ZIP"
              className="text-xs text-purple-600 hover:text-purple-800 flex items-center gap-1 disabled:opacity-50 shrink-0"
            >
              {downloadingAll ? <Loader className="h-3.5 w-3.5" /> : <DownloadCloud className="h-3.5 w-3.5" />}
              {downloadingAll ? 'Preparing…' : `Download all files (${allWidgetFiles.length})`}
            </button>
          )}
        </div>
      </CardHeader>
      <CardContent className="px-4 pb-4 relative">
        {isRefreshing && (
          <div className="absolute inset-0 bg-white/70 z-10 flex items-center justify-center rounded-b-lg">
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Loader className="h-4 w-4" />
              <span>Refreshing...</span>
            </div>
          </div>
        )}
        {items.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-3">No items</p>
        ) : displayColumnsMeta && displayColumnsMeta.length > 0 ? (
          <div className="max-h-[400px] overflow-y-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left text-xs font-medium text-gray-500 pb-1.5 pr-2">Name</th>
                  {displayColumnsMeta.map((col: any) => (
                    <th key={col.id} className="text-left text-xs font-medium text-gray-500 pb-1.5 px-2">{col.title}</th>
                  ))}
                  {widget.editable && <th className="w-6" />}
                  {hasFileColumns && <th className="w-6" />}
                </tr>
              </thead>
              <tbody>
                {items.map((item: any, i: number) => (
                  <tr
                    key={i}
                    className={`border-b last:border-0${widget.editable ? ' cursor-pointer hover:bg-gray-50' : ''}`}
                    onClick={widget.editable ? () => handleItemClick(item) : undefined}
                  >
                    <td className="py-1.5 pr-2 font-medium truncate max-w-[260px] min-w-[150px]">
                      {dashboardBase && item.id ? (
                        <a
                          href={`${dashboardBase}/patients/${item.id}${linkClientId ? `?clientId=${linkClientId}` : ''}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:underline"
                          onClick={e => e.stopPropagation()}
                        >
                          {item.name}
                        </a>
                      ) : item.name}
                    </td>
                    {displayColumnsMeta.map((col: any) => (
                      col.type === 'file' ? (
                        <td key={col.id} className="py-1.5 px-2 text-gray-600 align-top" onClick={e => e.stopPropagation()}>
                          <div className="max-w-[200px] min-w-0">
                            <FileCell
                              itemId={String(item.mondayItemId ?? item.id)}
                              columnId={col.id}
                              files={item.fileColumns?.[col.id] || []}
                              canManage={widget.fileColumns?.includes(col.id) || false}
                              onChanged={onRefresh}
                            />
                          </div>
                        </td>
                      ) : (
                        <td key={col.id} className="py-1.5 px-2 text-gray-600 truncate max-w-[120px]">
                          {(() => {
                            const val = (item.columnValues?.[col.id] || '').trim();
                            // Link/URL columns (e.g. Appt Note, Demo Sheet) store a URL as text.
                            // Render a clickable link that opens in a new tab instead of dumping
                            // the raw URL into the cell.
                            if (/^https?:\/\//i.test(val)) {
                              return (
                                <a
                                  href={val}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={val}
                                  className="text-purple-600 hover:text-purple-800 underline text-sm inline-flex items-center gap-1 min-w-0"
                                >
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                  <span className="truncate">Open</span>
                                </a>
                              );
                            }
                            // Admin-configured display format (cosmetic; the raw value stays in the tooltip).
                            const shown = applyFieldFormat(val, col.format);
                            return <span title={shown !== val ? val : undefined}>{shown || '-'}</span>;
                          })()}
                        </td>
                      )
                    ))}
                    {widget.editable && (
                      <td className="py-1.5 pl-1">
                        <Pencil className="h-3 w-3 text-gray-300" />
                      </td>
                    )}
                    {hasFileColumns && (
                      <td className="py-1.5 pl-1" onClick={e => e.stopPropagation()}>
                        {collectItemFiles(item).length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleDownloadRow(item)}
                            disabled={downloadingRowId === String(item.mondayItemId ?? item.id)}
                            title="Download this row's files as a ZIP"
                            className="text-gray-400 hover:text-purple-600 p-0.5 disabled:opacity-50"
                          >
                            {downloadingRowId === String(item.mondayItemId ?? item.id)
                              ? <Loader className="h-3.5 w-3.5" />
                              : <DownloadCloud className="h-3.5 w-3.5" />}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="max-h-[400px] overflow-y-auto">
            {items.map((item: any, i: number) => (
              <div
                key={i}
                className={`flex items-center justify-between py-1.5 border-b last:border-0 rounded px-1 -mx-1${widget.editable ? ' cursor-pointer hover:bg-gray-50' : ''}`}
                onClick={widget.editable ? () => handleItemClick(item) : undefined}
              >
                <span className="text-sm font-medium truncate max-w-[40%]">
                  {dashboardBase && item.id ? (
                    <a
                      href={`${dashboardBase}/patients/${item.id}${clientId ? `?clientId=${clientId}` : ''}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline"
                      onClick={e => e.stopPropagation()}
                    >
                      {item.name}
                    </a>
                  ) : item.name}
                </span>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-gray-400">{item.date}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${color.bg} ${color.text} truncate max-w-[120px]`}>
                    {item.status}
                  </span>
                  {widget.editable && <Pencil className="h-3 w-3 text-gray-300" />}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      {widget.editable && (
        <Dialog open={!!editingItem} onOpenChange={open => { if (!open) setEditingItem(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {dashboardBase && editingItem?.id ? (
                  <a
                    href={`${dashboardBase}/patients/${editingItem.id}${linkClientId ? `?clientId=${linkClientId}` : ''}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:underline"
                  >
                    {editingItem?.name}
                  </a>
                ) : editingItem?.name}
              </DialogTitle>
            </DialogHeader>
            <div className="py-4 space-y-4">
              {effectiveEditColumns.map(col => (
                <div key={col.id}>
                  <label className="text-sm font-medium text-gray-700 mb-2 block">
                    {widget.columnConfigs?.[col.id]?.label?.trim() || col.title}
                  </label>
                  {renderEditInputForColumn(col)}
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditingItem(null)} disabled={isSaving}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={isSaving}>
                {isSaving && <Loader className="h-4 w-4 mr-2" />}
                Save
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </Card>
  );
}

function PieChartWidget({ widget, data }: { widget: DashboardWidget; data: any }) {
  const color = COLOR_MAP[widget.color] || COLOR_MAP.blue;
  const Icon = ICON_MAP[widget.icon] || Hash;
  const chartData = data?.data || [];
  // 'sum' mode: slice values are sums of a numeric column — format them like a metric card.
  const sumMode = data?.valueMode === 'sum' || widget.valueMode === 'sum';
  const fmt = (v: any) => (typeof v === 'number' ? formatMetricValue(v, sumMode ? 'sum' : 'count', sumMode ? widget.valueFormat : undefined) : String(v ?? ''));
  const errorText = data?.error ? (WIDGET_ERROR_TEXT[data.error] || 'This chart is not available.') : '';
  const skipped = sumMode && typeof data?.skipped === 'number' ? data.skipped : 0;

  return (
    <Card className={`border ${color.accent}`}>
      <CardHeader className="pb-2 pt-4 px-4">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Icon className={`h-4 w-4 ${color.text}`} />
          {widget.title || 'Untitled'}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4">
        {chartData.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-8" title={errorText || undefined}>{errorText ? 'Not available' : 'No data'}</p>
        ) : (
          <>
            <ResponsiveContainer width="100%" height={180}>
              <RechartsPieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={70}
                  innerRadius={40}
                >
                  {chartData.map((_: any, index: number) => (
                    <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <RechartsTooltip formatter={(v: any) => fmt(v)} />
              </RechartsPieChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap justify-center gap-3 mt-2">
              {chartData.map((entry: any, index: number) => (
                <div key={entry.name} className="flex items-center gap-1">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
                  />
                  <span className="text-xs text-gray-500">{entry.name} ({fmt(entry.value)})</span>
                </div>
              ))}
            </div>
            {skipped > 0 && (
              <p className="text-xs text-amber-600 text-center mt-1">{skipped.toLocaleString()} row(s) without a numeric value were skipped</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function LineChartWidget({ widget, data }: { widget: DashboardWidget; data: any }) {
  const color = COLOR_MAP[widget.color] || COLOR_MAP.blue;
  const Icon = ICON_MAP[widget.icon] || Hash;
  const chartData = data?.data || [];

  return (
    <Card className={`border ${color.accent}`}>
      <CardHeader className="pb-2 pt-4 px-4">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Icon className={`h-4 w-4 ${color.text}`} />
          {widget.title || 'Untitled'}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4">
        {chartData.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-8">No data</p>
        ) : (
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <RechartsTooltip />
              <Line
                type="monotone"
                dataKey="value"
                stroke={CHART_COLORS[0]}
                strokeWidth={2}
                dot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

function WidgetSkeleton({ widget }: { widget: DashboardWidget }) {
  const color = COLOR_MAP[widget.color] || COLOR_MAP.blue;
  const Icon = ICON_MAP[widget.icon] || Hash;

  if (widget.type === 'count') {
    return (
      <Card className={`border ${color.accent}`}>
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">{widget.title || 'Untitled'}</p>
              <Skeleton className="h-9 w-16 mt-1" />
            </div>
            <div className={`p-3 rounded-full ${color.bg}`}>
              <Icon className={`h-6 w-6 ${color.text}`} />
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={`border ${color.accent}`}>
      <CardHeader className="pb-2 pt-4 px-4">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Icon className={`h-4 w-4 ${color.text}`} />
          {widget.title || 'Untitled'}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4">
        <div className="flex items-center justify-center py-8">
          <Loader className="h-5 w-5 text-gray-400" />
        </div>
      </CardContent>
    </Card>
  );
}

// Tailwind column span for the slot renderer. `size` is the source of truth (the admin Layout tab
// keeps it in step with the grid width); a legacy widget without a size falls back to its layout.
function sizeClassFor(size: string): string {
  switch (size) {
    case 'small': return 'col-span-1';
    case 'medium': return 'col-span-1 md:col-span-2';
    case 'large': return 'col-span-1 md:col-span-2 lg:col-span-4';
    default: return 'col-span-1';
  }
}
const effectiveSize = (w: DashboardWidget): string => w.size || (w.layout ? widthToSize(w.layout.w) : 'small');
const EMPTY_WIDGETS: DashboardWidget[] = [];

/**
 * Widget data for a dashboard, loaded one board at a time (see fetchWidgetDataProgressive).
 * `pending` holds the ids still waiting for their board; those cards show a skeleton. Skeletons
 * appear on the first load only: a refresh updates the cards in place.
 */
function useWidgetData(
  config: WidgetsConfig | undefined, clientId: string | null | undefined, userScope: string, refreshKey: number,
) {
  const [widgetData, setWidgetData] = useState<Record<string, any>>({});
  const [pending, setPending] = useState<ReadonlySet<string>>(
    () => new Set(config?.enabled ? (config.widgets || []).map(w => w.id) : []),
  );
  // The server's result cache is skipped only on the run a refresh started, not on every later
  // re-run of the effect (the parent passes a new `config` object on each of its renders).
  const lastForcedKey = useRef(0);

  useEffect(() => {
    if (!config?.enabled || !config.widgets?.length) {
      setPending(new Set());
      return;
    }
    if (refreshKey === 0) setPending(new Set(config.widgets.map(w => w.id)));
    const force = refreshKey > lastForcedKey.current;
    lastForcedKey.current = refreshKey;

    let cancelled = false;
    fetchWidgetDataProgressive(config.widgets, clientId, userScope, force, (ids, data) => {
      if (cancelled) return;
      setWidgetData(prev => ({ ...prev, ...data }));
      setPending(prev => {
        const next = new Set(prev);
        ids.forEach(id => next.delete(id));
        return next;
      });
    });
    return () => { cancelled = true; };
  }, [config, clientId, userScope, refreshKey]);

  return { widgetData, pending };
}

export function DashboardWidgets({ config, clientId, slot }: DashboardWidgetsProps) {
  const userScope = useAuth().user?.uid || '';
  const [refreshKey, setRefreshKey] = useState(0);
  const { widgetData, pending } = useWidgetData(config, clientId, userScope, refreshKey);

  const handleRefresh = useCallback(() => {
    invalidateWidgetCache();
    setRefreshKey(k => k + 1);
  }, []);

  // Filter by slot if provided
  const slotWidgets = config?.enabled && config.widgets?.length
    ? (slot != null ? config.widgets.filter(w => (w.placement || 1) === slot) : config.widgets)
    : [];

  if (slotWidgets.length === 0) return null;

  const sortedWidgets = [...slotWidgets].sort((a, b) => a.order - b.order);

  return (
    <div className="mb-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {sortedWidgets.map(widget => (
          <div key={widget.id} className={sizeClassFor(effectiveSize(widget))}>
            {pending.has(widget.id) ? (
              <WidgetSkeleton widget={widget} />
            ) : (
              <>
                {widget.type === 'count' && <MetricWidget widget={widget} data={widgetData[widget.id]} clientId={clientId} />}
                {widget.type === 'list' && <ListWidget widget={widget} data={widgetData[widget.id]} onRefresh={handleRefresh} clientId={clientId} />}
                {widget.type === 'pie_chart' && <PieChartWidget widget={widget} data={widgetData[widget.id]} />}
                {widget.type === 'line_chart' && <LineChartWidget widget={widget} data={widgetData[widget.id]} />}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Free-grid variant: renders ALL widgets in a single draggable/resizable grid.
// Company admins can toggle "Edit Layout" to move & resize widgets; the result
// is persisted per company via /api/stakeholder/widgets/layout. Other roles
// (editable=false) just see the saved arrangement, read-only.
// ---------------------------------------------------------------------------

const ResponsiveGridLayout = WidthProvider(Responsive);

// Grid model (sizes, heights, precedence override -> admin layout -> flow) lives in
// lib/widgets/grid-layout.ts and is shared with the admin Layout tab and the layout route.

export function DashboardWidgetsGrid({
  config,
  clientId,
  editable = false,
}: {
  config?: WidgetsConfig;
  clientId?: string | null;
  editable?: boolean;
}) {
  const userScope = useAuth().user?.uid || '';
  const [refreshKey, setRefreshKey] = useState(0);
  const { widgetData, pending } = useWidgetData(config, clientId, userScope, refreshKey);
  const [override, setOverride] = useState<WidgetLayoutMap>({});
  const [editMode, setEditMode] = useState(false);
  const [draftLayout, setDraftLayout] = useState<GridItem[] | null>(null);
  // Render a skeleton until the saved layout arrives (or 1.5 s) so the grid never shows the
  // default arrangement and then jumps.
  const [layoutLoaded, setLayoutLoaded] = useState(false);
  // "Reset to default" followed by Save clears the saved override instead of pinning the flow.
  const [resetPending, setResetPending] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleRefresh = useCallback(() => {
    invalidateWidgetCache();
    setRefreshKey(k => k + 1);
  }, []);

  const widgets = config?.enabled && config.widgets?.length ? config.widgets : EMPTY_WIDGETS;

  // Fetch the saved (company-wide) layout override
  useEffect(() => {
    let cancelled = false;
    const fallback = setTimeout(() => { if (!cancelled) setLayoutLoaded(true); }, 1500);
    fetch('/api/stakeholder/widgets/layout', { credentials: 'include' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!cancelled && d?.layout) setOverride(d.layout); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLayoutLoaded(true); });
    return () => { cancelled = true; clearTimeout(fallback); };
  }, []);

  const baseLayout = useMemo(() => buildGridLayout(widgets, override), [widgets, override]);

  if (!widgets.length) return null;

  const layout = editMode && draftLayout ? draftLayout : baseLayout;

  const handleSave = async () => {
    setSaving(true);
    // After "Reset" with no further drag/resize, save {} so the override is cleared and the
    // company layout, then the admin layout, then the flow applies again.
    const map: WidgetLayoutMap = resetPending ? {} : layoutItemsToMap(draftLayout || baseLayout);
    try {
      const res = await fetch('/api/stakeholder/widgets/layout', {
        method: 'POST',
        credentials: 'include',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ layout: map }),
      });
      if (res.ok) {
        setOverride(map);
        setEditMode(false);
        setDraftLayout(null);
        setResetPending(false);
        toast.success(resetPending ? 'Layout reset to default' : 'Layout saved');
      } else {
        toast.error('Failed to save layout');
      }
    } catch {
      toast.error('Failed to save layout');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mb-6">
      {editable && (
        <div className="flex items-center justify-end gap-2 mb-3">
          {editMode ? (
            <>
              <span className="text-xs text-gray-500 mr-auto flex items-center gap-1">
                <Move className="h-3.5 w-3.5" /> Drag to move, drag the bottom-right corner to resize
              </span>
              <Button size="sm" variant="ghost" title="Back to the default arrangement (saving then clears your personal layout)"
                onClick={() => { setDraftLayout(buildGridLayout(widgets, {})); setResetPending(true); }}>
                <RotateCcw className="h-4 w-4 mr-1" /> Reset to default
              </Button>
              <Button size="sm" variant="outline" disabled={saving} onClick={() => { setDraftLayout(null); setEditMode(false); setResetPending(false); }}>
                <X className="h-4 w-4 mr-1" /> Cancel
              </Button>
              <Button size="sm" className="bg-blue-600 hover:bg-blue-700" disabled={saving} onClick={handleSave}>
                {saving ? <Loader className="h-4 w-4 mr-1" /> : <Save className="h-4 w-4 mr-1" />} Save Layout
              </Button>
            </>
          ) : (
            <Button size="sm" variant="outline" onClick={() => { setDraftLayout(baseLayout); setEditMode(true); }}>
              <Pencil className="h-4 w-4 mr-1" /> Edit Layout
            </Button>
          )}
        </div>
      )}

      {!layoutLoaded ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...widgets].sort((a, b) => a.order - b.order).map(widget => (
            <div key={widget.id} className={sizeClassFor(effectiveSize(widget))}>
              <WidgetSkeleton widget={widget} />
            </div>
          ))}
        </div>
      ) : (
      <ResponsiveGridLayout
        className="layout"
        layouts={{ lg: layout, md: layout }}
        breakpoints={GRID_BREAKPOINTS}
        cols={GRID_COLS_BY_BREAKPOINT}
        rowHeight={ROW_HEIGHT}
        margin={GRID_MARGIN}
        isDraggable={editMode}
        isResizable={editMode}
        compactType="vertical"
        onLayoutChange={(current: any) => { if (editMode) setDraftLayout(current); }}
        onDragStop={() => setResetPending(false)}
        onResizeStop={() => setResetPending(false)}
      >
        {widgets.map(widget => (
          <div
            key={widget.id}
            className={`overflow-hidden ${editMode ? 'rounded-lg ring-2 ring-blue-300 cursor-move' : ''}`}
          >
            {pending.has(widget.id) ? (
              <WidgetSkeleton widget={widget} />
            ) : (
              <div className={`h-full overflow-auto ${editMode ? 'pointer-events-none' : ''}`}>
                {widget.type === 'count' && <MetricWidget widget={widget} data={widgetData[widget.id]} clientId={clientId} />}
                {widget.type === 'list' && <ListWidget widget={widget} data={widgetData[widget.id]} onRefresh={handleRefresh} clientId={clientId} />}
                {widget.type === 'pie_chart' && <PieChartWidget widget={widget} data={widgetData[widget.id]} />}
                {widget.type === 'line_chart' && <LineChartWidget widget={widget} data={widgetData[widget.id]} />}
              </div>
            )}
          </div>
        ))}
      </ResponsiveGridLayout>
      )}
    </div>
  );
}
