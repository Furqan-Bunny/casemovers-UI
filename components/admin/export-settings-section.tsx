'use client';

import React, { useEffect, useId, useState } from 'react';
import { Download } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  EXPORT_FORMATS,
  EXPORT_FORMAT_LABELS,
  type BoardExportConfig,
  type ExportFormat,
} from '@/lib/types/dashboard';

// The export API never writes more than this many rows in one file. An admin cap can only
// lower it, so the input refuses anything above it.
const SERVER_MAX_ROWS = 5000;

export interface ExportSettingsColumn {
  id: string;
  title: string;
  type?: string;
}

interface ExportSettingsSectionProps {
  // The board's VISIBLE columns, in display order. Hidden columns are never exportable, so
  // they are not offered here.
  visibleColumns: ExportSettingsColumn[];
  value: BoardExportConfig | undefined;
  onChange: (next: BoardExportConfig | undefined) => void;
}

// Parse the "Rows per export" text. Empty or out-of-range => undefined (use the server default).
function parseMaxRows(text: string): number | undefined {
  if (text.trim() === '') return undefined;
  const n = Number(text);
  return Number.isInteger(n) && n >= 1 && n <= SERVER_MAX_ROWS ? n : undefined;
}

// Per-board "Data export" settings. Controlled: every change computes the next config and
// hands it to onChange. Export is OFF unless enabled; when on, every visible column is
// exportable except the ones in excludedColumns (a deny-list).
export function ExportSettingsSection({ visibleColumns, value, onChange }: ExportSettingsSectionProps) {
  const idBase = useId();
  const enabled = value?.enabled === true;
  const formats: ExportFormat[] = value?.formats || [];
  const excluded: string[] = value?.excludedColumns || [];
  const visibleIds = visibleColumns.map(c => c.id);
  const exportableCount = visibleIds.filter(id => !excluded.includes(id)).length;

  // The number input keeps its own text so a half-typed or out-of-range value does not snap
  // back to empty while the admin is still typing.
  const [maxRowsText, setMaxRowsText] = useState<string>(value?.maxRows ? String(value.maxRows) : '');
  useEffect(() => {
    if (parseMaxRows(maxRowsText) !== value?.maxRows) {
      setMaxRowsText(value?.maxRows ? String(value.maxRows) : '');
    }
    // Only re-sync when the stored cap changes from outside (load, copy); the text itself is local.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.maxRows]);

  const emit = (next: { enabled: boolean; formats: ExportFormat[]; excludedColumns: string[]; maxRows?: number }) => {
    const out: BoardExportConfig = {
      enabled: next.enabled,
      formats: next.formats,
      excludedColumns: next.excludedColumns,
    };
    if (next.maxRows !== undefined) out.maxRows = next.maxRows;
    onChange(out);
  };

  const current = () => ({
    enabled,
    formats: [...formats],
    excludedColumns: [...excluded],
    maxRows: value?.maxRows,
  });

  const handleToggle = (on: boolean) => {
    if (on) {
      // Keep earlier choices when they exist. An empty format list is not a choice worth
      // keeping (it would hide the button), so it falls back to every format.
      emit({
        enabled: true,
        formats: value && value.formats.length > 0 ? [...value.formats] : [...EXPORT_FORMATS],
        excludedColumns: value ? [...value.excludedColumns] : [],
        maxRows: value?.maxRows,
      });
    } else {
      emit({ ...current(), enabled: false });
    }
  };

  const handleFormatToggle = (format: ExportFormat, checked: boolean) => {
    const next = checked
      ? EXPORT_FORMATS.filter(f => f === format || formats.includes(f))
      : formats.filter(f => f !== format);
    emit({ ...current(), formats: [...next] });
  };

  const handleMaxRowsChange = (text: string) => {
    setMaxRowsText(text);
    emit({ ...current(), maxRows: parseMaxRows(text) });
  };

  const handleColumnToggle = (columnId: string, allowed: boolean) => {
    const next = allowed
      ? excluded.filter(id => id !== columnId)
      : excluded.includes(columnId) ? excluded : [...excluded, columnId];
    emit({ ...current(), excludedColumns: next });
  };

  const allowAll = () => emit({ ...current(), excludedColumns: [] });
  const blockAll = () => emit({ ...current(), excludedColumns: Array.from(new Set([...excluded, ...visibleIds])) });

  const switchId = `${idBase}-export-enabled`;
  const rowsId = `${idBase}-export-rows`;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Download className="h-4 w-4 text-slate-600" />
        <Label className="text-sm font-medium">Data export</Label>
        <Badge variant="secondary" className={enabled ? 'text-xs bg-slate-100 text-slate-700' : 'text-xs'}>
          {enabled ? `${exportableCount} of ${visibleIds.length} fields` : 'Off'}
        </Badge>
      </div>

      <div className="flex items-center gap-2">
        <Switch id={switchId} checked={enabled} onCheckedChange={handleToggle} />
        <Label htmlFor={switchId} className="text-sm font-normal cursor-pointer">
          Let users export this board&apos;s data
        </Label>
      </div>

      {!enabled ? (
        <p className="text-xs text-gray-500">Users see no Export button on this board.</p>
      ) : (
        <div className="space-y-4 p-3 bg-slate-50 rounded-lg border border-slate-200">
          {/* File types */}
          <div className="space-y-2">
            <Label className="text-xs font-medium">File types users can choose</Label>
            <div className="flex flex-wrap items-center gap-4">
              {EXPORT_FORMATS.map(format => {
                const formatId = `${idBase}-export-format-${format}`;
                return (
                  <div key={format} className="flex items-center gap-2">
                    <Checkbox
                      id={formatId}
                      checked={formats.includes(format)}
                      onCheckedChange={(checked) => handleFormatToggle(format, checked === true)}
                    />
                    <Label htmlFor={formatId} className="text-sm font-normal cursor-pointer">
                      {EXPORT_FORMAT_LABELS[format]}
                    </Label>
                  </div>
                );
              })}
            </div>
            {formats.length === 0 && (
              <p className="text-xs text-amber-600">
                Choose at least one file type or users won&apos;t see the Export button.
              </p>
            )}
          </div>

          {/* Row cap */}
          <div className="space-y-1">
            <Label htmlFor={rowsId} className="text-xs font-medium">Rows per export</Label>
            <Input
              id={rowsId}
              type="number"
              min={1}
              max={SERVER_MAX_ROWS}
              step={1}
              placeholder={String(SERVER_MAX_ROWS)}
              value={maxRowsText}
              onChange={(e) => handleMaxRowsChange(e.target.value)}
              className="h-8 w-32 text-sm"
            />
            <p className="text-xs text-gray-500">Leave empty for the default limit of 5,000 rows.</p>
          </div>

          {/* Exportable fields */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs font-medium">Fields users can export</Label>
              {visibleColumns.length > 0 && (
                <div className="flex items-center gap-3">
                  <button type="button" className="text-xs text-blue-600 hover:underline" onClick={allowAll}>
                    Allow all
                  </button>
                  <button type="button" className="text-xs text-blue-600 hover:underline" onClick={blockAll}>
                    Block all
                  </button>
                </div>
              )}
            </div>
            <p className="text-xs text-gray-500">
              Every visible field can be exported unless you turn it off here. Hidden fields are never exported.
            </p>
            {visibleColumns.length === 0 ? (
              <p className="text-xs text-gray-500 italic">Choose visible columns first.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {visibleColumns.map(column => {
                  const columnCheckboxId = `${idBase}-export-col-${column.id}`;
                  const allowed = !excluded.includes(column.id);
                  return (
                    <div key={column.id} className="flex items-center gap-2">
                      <Checkbox
                        id={columnCheckboxId}
                        checked={allowed}
                        onCheckedChange={(checked) => handleColumnToggle(column.id, checked === true)}
                      />
                      <Label
                        htmlFor={columnCheckboxId}
                        className={`text-sm font-normal cursor-pointer flex items-center gap-1 min-w-0 ${allowed ? '' : 'text-gray-400'}`}
                      >
                        <span className="truncate">{column.title}</span>
                        {column.type && (
                          <Badge variant="outline" className="ml-1 text-xs shrink-0">{column.type}</Badge>
                        )}
                      </Label>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
