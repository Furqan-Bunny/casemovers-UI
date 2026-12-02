'use client';

/**
 * Export dialog — the end-user side of the CSV / Excel / PDF board export.
 *
 * The dialog only draws what the server already decided: `exportConfig` arrives with the board
 * payload and says which formats are allowed, which visible columns the admin blocked and the
 * row cap. The server re-checks all of it on POST /api/stakeholder/boards/{slug}/export.
 */

import { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, Download, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ScrollArea } from '@/components/ui/scroll-area';
import { csrfHeaders } from '@/lib/csrf';
import { EXPORT_NAME_COLUMN_ID } from '@/lib/export/export-policy';
import type { BoardExportMeta } from '@/lib/export/export-policy';
import { EXPORT_FORMAT_LABELS } from '@/lib/types/dashboard';
import type { ExportFormat } from '@/lib/types/dashboard';

import { Loader } from '@/components/ui/loader';
export interface ExportColumn {
  id: string;
  title: string;
  type?: string;
}

export interface ExportButtonProps {
  boardSlug: string;
  boardName: string;
  /** `board.columns` — already in admin display order with final titles. */
  columns: ExportColumn[];
  exportConfig?: BoardExportMeta | null;
  /** The FULL filtered + sorted list the user is looking at (never the paginated page). */
  items: Array<{ id: string }>;
  /** Row selection, when the page has one. Ids that are not in `items` are ignored. */
  selectedIds?: Set<string>;
  /** The tenant the page streamed the board for (`?clientId=`), so the API resolves the same one. */
  clientId?: string | null;
  /** Header text the page uses for `item.name`. Defaults to "Item name". */
  nameColumnLabel?: string;
  /** The board is still streaming rows in. Exporting then would leave out the rows not loaded yet. */
  loading?: boolean;
}

export interface ExportDialogProps extends ExportButtonProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const FORMAT_ORDER: ReadonlyArray<ExportFormat> = ['csv', 'xlsx', 'pdf'];
const FORMAT_HINTS: Record<ExportFormat, string> = {
  csv: 'Opens in any spreadsheet app',
  xlsx: 'Formatted workbook (.xlsx)',
  pdf: 'Printable table',
};
/** Subitem values are folded onto parent rows for filtering only; the server never exports them. */
const SUBITEM_PREFIX = 'subitem__';

type RowScope = 'selected' | 'all';

const pluralRows = (n: number) => (n === 1 ? 'row' : 'rows');

/** An admin previewing as a user has a JS-readable `preview-user` cookie; the API refuses exports then. */
function isPreviewMode(): boolean {
  if (typeof document === 'undefined') return false;
  return /(?:^|;\s*)preview-user=/.test(document.cookie);
}

function filenameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const encoded = header.match(/filename\*=(?:UTF-8'')?([^;]+)/i);
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1].trim().replace(/^"|"$/g, ''));
    } catch {
      // fall through to the plain form
    }
  }
  const plain = header.match(/filename="?([^";]+)"?/i);
  return plain ? plain[1].trim() : null;
}

function fallbackFilename(boardName: string, format: ExportFormat): string {
  const base = boardName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'board';
  return `${base}-export.${format}`;
}

// Same download mechanics as lib/bulk-download.ts.
function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function ExportDialog({
  open,
  onOpenChange,
  boardSlug,
  boardName,
  columns,
  exportConfig,
  items,
  selectedIds,
  clientId,
  nameColumnLabel,
  loading = false,
}: ExportDialogProps) {
  const idPrefix = useId();

  // ---- Derived from props ----
  const allowedFormats = FORMAT_ORDER.filter((f) => exportConfig?.formats?.includes(f));
  const excludedSet = new Set(exportConfig?.excludedColumns ?? []);
  const isBlocked = (id: string) => excludedSet.has(id) || id.startsWith(SUBITEM_PREFIX);
  const nameField: ExportColumn = { id: EXPORT_NAME_COLUMN_ID, title: nameColumnLabel || 'Item name' };
  // Exportable fields in `columns` order, item name first; blocked fields are listed separately.
  const exportableFields: ExportColumn[] = [
    nameField,
    ...columns.filter((c) => c.id !== EXPORT_NAME_COLUMN_ID && !isBlocked(c.id)),
  ];
  const blockedFields: ExportColumn[] = columns.filter((c) => c.id !== EXPORT_NAME_COLUMN_ID && isBlocked(c.id));
  const selectedRows = selectedIds && selectedIds.size > 0 ? items.filter((it) => selectedIds.has(String(it.id))) : [];
  const hasSelection = selectedRows.length > 0;
  const maxRows = exportConfig?.maxRows ?? 0;

  // ---- Dialog state ----
  const [format, setFormat] = useState<ExportFormat>(allowedFormats[0] ?? 'csv');
  const [rowScope, setRowScope] = useState<RowScope>(hasSelection ? 'selected' : 'all');
  const [checked, setChecked] = useState<Set<string>>(() => new Set(exportableFields.map((f) => f.id)));
  const [submitting, setSubmitting] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);

  // The reset effect reads the latest defaults through a ref so it runs only when the dialog
  // opens: the board keeps streaming while the dialog is open and that must not wipe the
  // user's choices.
  const defaultsRef = useRef({
    format: allowedFormats[0] ?? ('csv' as ExportFormat),
    rowScope: (hasSelection ? 'selected' : 'all') as RowScope,
    fieldIds: exportableFields.map((f) => f.id),
  });
  defaultsRef.current = {
    format: allowedFormats[0] ?? ('csv' as ExportFormat),
    rowScope: hasSelection ? 'selected' : 'all',
    fieldIds: exportableFields.map((f) => f.id),
  };

  useEffect(() => {
    if (!open) return;
    const d = defaultsRef.current;
    setFormat(d.format);
    setRowScope(d.rowScope);
    setChecked(new Set(d.fieldIds));
    setSubmitting(false);
    setPreviewMode(isPreviewMode());
  }, [open]);

  const checkedFields = exportableFields.filter((f) => checked.has(f.id));
  const checkedCount = checkedFields.length;
  const rowsToExport = hasSelection && rowScope === 'selected' ? selectedRows : items;
  const rowCount = rowsToExport.length;
  const overLimit = maxRows > 0 && rowCount > maxRows;
  const canExport =
    !!exportConfig?.enabled &&
    allowedFormats.length > 0 &&
    !previewMode &&
    !submitting &&
    !loading &&
    checkedCount > 0 &&
    rowCount > 0 &&
    !overLimit;

  const toggleField = (id: string, on: boolean) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  };
  const selectAllFields = () => setChecked(new Set(exportableFields.map((f) => f.id)));
  const clearFields = () => setChecked(new Set());

  const handleExport = async () => {
    if (!canExport) return;
    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        format,
        // Rows in the order the user sees them (the page passes its sorted list).
        itemIds: rowsToExport.map((it) => String(it.id)),
        // `exportableFields` keeps `columns` order with the name pseudo-column first.
        columnIds: checkedFields.map((f) => f.id),
      };
      if (clientId) body.clientId = clientId;

      const response = await fetch(`/api/stakeholder/boards/${encodeURIComponent(boardSlug)}/export`, {
        method: 'POST',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        if (response.status === 401) {
          toast.error('Session expired. Please log in again.');
          return;
        }
        if (response.status === 429) {
          toast.error('Too many exports. Please wait a few minutes and try again.');
          return;
        }
        const errorData = await response.json().catch(() => null);
        const message =
          typeof errorData?.error === 'string' && errorData.error.trim() ? errorData.error : 'Export failed. Please try again.';
        toast.error(message);
        return;
      }

      const skipped = parseInt(response.headers.get('X-Export-Skipped') || '0', 10) || 0;
      const filename =
        filenameFromDisposition(response.headers.get('Content-Disposition')) || fallbackFilename(boardName, format);
      const blob = await response.blob();
      triggerDownload(blob, filename);

      onOpenChange(false);
      if (skipped > 0) {
        toast.warning(`Export downloaded. ${skipped} row(s) were withheld because you don't have access to them.`);
      } else {
        toast.success('Export downloaded');
      }
    } catch (err) {
      console.error('Export error:', err);
      toast.error('Export failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && submitting) return; // keep the dialog up while the file is being prepared
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Export {boardName}</DialogTitle>
          <DialogDescription>
            Choose a file type and the fields to include. Only fields you can see here can be exported.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {/* File type */}
          <div className="space-y-2">
            <p id={`${idPrefix}-format-label`} className="text-sm font-medium text-gray-900">
              File type
            </p>
            <RadioGroup
              value={format}
              onValueChange={(v) => setFormat(v as ExportFormat)}
              aria-labelledby={`${idPrefix}-format-label`}
              className="flex gap-2"
            >
              {allowedFormats.map((f) => {
                const id = `${idPrefix}-format-${f}`;
                return (
                  <div key={f} className="flex-1 min-w-0">
                    <RadioGroupItem value={f} id={id} className="peer sr-only" disabled={submitting} />
                    <Label
                      htmlFor={id}
                      className="flex h-full flex-col gap-1 rounded-md border border-gray-200 p-3 cursor-pointer hover:bg-gray-50 peer-data-[state=checked]:border-[#2B8C82] peer-data-[state=checked]:bg-[#2B8C82]/10 peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2"
                    >
                      <span className="text-sm font-medium text-gray-900">{EXPORT_FORMAT_LABELS[f]}</span>
                      <span className="text-xs font-normal text-gray-500">{FORMAT_HINTS[f]}</span>
                    </Label>
                  </div>
                );
              })}
            </RadioGroup>
          </div>

          {/* Rows */}
          <div className="space-y-2">
            <p id={`${idPrefix}-rows-label`} className="text-sm font-medium text-gray-900">
              Rows
            </p>
            {hasSelection ? (
              <RadioGroup
                value={rowScope}
                onValueChange={(v) => setRowScope(v as RowScope)}
                aria-labelledby={`${idPrefix}-rows-label`}
                className="gap-2"
              >
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="selected" id={`${idPrefix}-rows-selected`} disabled={submitting} />
                  <Label htmlFor={`${idPrefix}-rows-selected`} className="font-normal cursor-pointer">
                    Selected rows ({selectedRows.length})
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="all" id={`${idPrefix}-rows-all`} disabled={submitting} />
                  <Label htmlFor={`${idPrefix}-rows-all`} className="font-normal cursor-pointer">
                    All rows in view ({items.length})
                  </Label>
                </div>
              </RadioGroup>
            ) : items.length === 0 ? (
              <p className="text-sm text-gray-500">There are no rows to export.</p>
            ) : (
              <p className="text-sm text-gray-600">
                All {items.length} {pluralRows(items.length)} in view will be exported.
              </p>
            )}
          </div>

          {/* Fields */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-gray-900">Fields</p>
                <Badge variant="secondary">
                  {checkedCount} of {exportableFields.length} fields
                </Badge>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  className="text-xs text-blue-600 hover:underline"
                  onClick={selectAllFields}
                  disabled={submitting}
                >
                  Select all
                </button>
                <button
                  type="button"
                  className="text-xs text-blue-600 hover:underline"
                  onClick={clearFields}
                  disabled={submitting}
                >
                  Clear
                </button>
              </div>
            </div>
            <ScrollArea className="rounded-md border [&>[data-radix-scroll-area-viewport]]:max-h-[260px]">
              <div className="p-2 space-y-0.5">
                {exportableFields.map((f) => {
                  const id = `${idPrefix}-field-${f.id}`;
                  return (
                    <div key={f.id} className="flex items-center gap-2 rounded px-1.5 py-1 hover:bg-gray-50">
                      <Checkbox
                        id={id}
                        checked={checked.has(f.id)}
                        onCheckedChange={(v) => toggleField(f.id, v === true)}
                        disabled={submitting}
                      />
                      <Label htmlFor={id} className="flex-1 min-w-0 truncate py-0.5 font-normal cursor-pointer">
                        {f.title}
                      </Label>
                    </div>
                  );
                })}

                {blockedFields.length > 0 && (
                  <>
                    <div className="flex items-center gap-2 pt-3 pb-1 text-xs text-gray-500">
                      <span className="h-px flex-1 bg-gray-200" aria-hidden="true" />
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      <span>Not available for export</span>
                      <span className="h-px flex-1 bg-gray-200" aria-hidden="true" />
                    </div>
                    {blockedFields.map((f) => {
                      const id = `${idPrefix}-field-${f.id}`;
                      return (
                        <div
                          key={f.id}
                          className="flex items-center gap-2 px-1.5 py-1"
                          title="Your administrator has turned off export for this field"
                          aria-disabled="true"
                        >
                          <Checkbox id={id} checked={false} disabled aria-disabled="true" />
                          <Label
                            htmlFor={id}
                            className="flex-1 min-w-0 truncate py-0.5 font-normal text-gray-400 cursor-not-allowed"
                          >
                            {f.title}
                          </Label>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            </ScrollArea>
          </div>

          {overLimit && (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                This export is limited to {maxRows.toLocaleString()} rows. Narrow the view or select fewer rows.
              </AlertDescription>
            </Alert>
          )}

          {loading && (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                The board is still loading rows. Export becomes available once every row has loaded, so none are left out.
              </AlertDescription>
            </Alert>
          )}

          {previewMode && (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>Exports aren&apos;t available while previewing as a user.</AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter className="gap-2 sm:items-center sm:justify-between">
          <p className="text-xs text-gray-500">This export is recorded in the activity log.</p>
          <div className="flex items-center justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button onClick={handleExport} disabled={!canExport}>
              {submitting ? (
                <>
                  <Loader className="h-4 w-4 mr-2" />
                  Preparing file…
                </>
              ) : (
                `Export ${rowCount} ${pluralRows(rowCount)}`
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Toolbar button that opens the export dialog. Renders nothing unless the admin enabled
 * export on this board with at least one format.
 */
export function ExportButton(props: ExportButtonProps) {
  const { exportConfig } = props;
  const [open, setOpen] = useState(false);
  // Remount the dialog on every open so its selections start from the defaults.
  const [openCount, setOpenCount] = useState(0);

  if (!exportConfig?.enabled || !exportConfig.formats || exportConfig.formats.length === 0) return null;

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setOpenCount((n) => n + 1);
          setOpen(true);
        }}
      >
        <Download className="h-4 w-4 mr-2" />
        Export
      </Button>
      <ExportDialog key={openCount} {...props} open={open} onOpenChange={setOpen} />
    </>
  );
}
