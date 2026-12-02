'use client';

// Admin display-format editor for a field (date / number / currency / phone + affixes). Shared by
// the board-level column settings and the widget editor (metric value, list columns). Cosmetic
// only: the formatted text is produced by lib/format-field applyFieldFormat at render time.
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { SlidersHorizontal } from 'lucide-react';
import { applyFieldFormat } from '@/lib/format-field';
import type { FieldFormatConfig } from '@/lib/types/dashboard';

export const FORMAT_PRESETS: { label: string; config: FieldFormatConfig }[] = [
  { label: 'Currency', config: { type: 'currency', decimals: 2, currencySymbol: '$', thousandsSeparator: true } },
  { label: 'Whole number', config: { type: 'number', decimals: 0, thousandsSeparator: true } },
  { label: '2 decimals', config: { type: 'number', decimals: 2, thousandsSeparator: true } },
  { label: 'Percent', config: { type: 'number', decimals: 1, suffix: '%' } },
];

export function hasFieldFormat(f?: FieldFormatConfig | null): boolean {
  return !!(f && ((f.type && f.type !== 'auto') || f.prefix || f.suffix || f.placeholder));
}

export function FieldFormatPopover({
  value,
  onChange,
  onReplace,
  onClear,
  sample,
  showPresets = false,
  title = 'Format',
  align = 'end',
  buttonClassName = '',
  disabled = false,
}: {
  value?: FieldFormatConfig | null;
  /** Merge a partial change into the current format. */
  onChange: (patch: Partial<FieldFormatConfig>) => void;
  /** Replace the whole format (used by presets). Falls back to onChange when absent. */
  onReplace?: (next: FieldFormatConfig) => void;
  onClear?: () => void;
  /** A raw value to preview the format with. */
  sample?: string;
  showPresets?: boolean;
  title?: string;
  align?: 'start' | 'center' | 'end';
  buttonClassName?: string;
  disabled?: boolean;
}) {
  const fmt: FieldFormatConfig = value || {};
  const active = hasFieldFormat(fmt);
  const replace = onReplace || ((next: FieldFormatConfig) => onChange(next));

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title={title}
          disabled={disabled}
          className={`h-6 w-6 p-0 ${active ? 'text-blue-600' : 'text-gray-400'} ${buttonClassName}`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align={align} className="w-72 p-3 space-y-3">
        {showPresets && (
          <div className="flex flex-wrap gap-1">
            {FORMAT_PRESETS.map(p => (
              <Button
                key={p.label}
                type="button"
                variant="outline"
                size="sm"
                className="h-6 px-2 text-[11px]"
                onClick={() => replace({ ...p.config })}
              >
                {p.label}
              </Button>
            ))}
          </div>
        )}

        <div className="space-y-1">
          <Label className="text-xs font-medium">{title}</Label>
          <Select
            value={fmt.type || 'auto'}
            onValueChange={(v) => onChange({ type: v as FieldFormatConfig['type'] })}
          >
            <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">Auto (default)</SelectItem>
              <SelectItem value="text">Text</SelectItem>
              <SelectItem value="number">Number</SelectItem>
              <SelectItem value="currency">Currency</SelectItem>
              <SelectItem value="date">Date</SelectItem>
              <SelectItem value="phone">Phone</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {fmt.type === 'date' && (
          <div className="space-y-2">
            <div className="space-y-1">
              <Label className="text-xs">Date style</Label>
              <Select
                value={fmt.dateStyle || 'MM/DD/YYYY'}
                onValueChange={(v) => onChange({ dateStyle: v })}
              >
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="MM/DD/YYYY">MM/DD/YYYY</SelectItem>
                  <SelectItem value="DD/MM/YYYY">DD/MM/YYYY</SelectItem>
                  <SelectItem value="YYYY-MM-DD">YYYY-MM-DD</SelectItem>
                  <SelectItem value="MMM D, YYYY">MMM D, YYYY</SelectItem>
                  <SelectItem value="MMMM D, YYYY">Month D, YYYY</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between">
              <Label className="text-xs">Include time</Label>
              <Switch
                checked={!!fmt.includeTime}
                onCheckedChange={(c) => onChange({ includeTime: c })}
              />
            </div>
            {fmt.includeTime && (
              <Select
                value={fmt.timeFormat || '12h'}
                onValueChange={(v) => onChange({ timeFormat: v as '12h' | '24h' })}
              >
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="12h">12-hour (1:30 PM)</SelectItem>
                  <SelectItem value="24h">24-hour (13:30)</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>
        )}

        {(fmt.type === 'number' || fmt.type === 'currency') && (
          <div className="space-y-2">
            {fmt.type === 'currency' && (
              <div className="space-y-1">
                <Label className="text-xs">Currency symbol</Label>
                <Input
                  value={fmt.currencySymbol ?? '$'}
                  onChange={(e) => onChange({ currencySymbol: e.target.value })}
                  className="h-8 text-xs"
                />
              </div>
            )}
            <div className="space-y-1">
              <Label className="text-xs">Decimal places</Label>
              <Input
                type="number"
                min={0}
                max={6}
                value={fmt.decimals ?? (fmt.type === 'currency' ? 2 : 0)}
                onChange={(e) => onChange({ decimals: Number(e.target.value) })}
                className="h-8 text-xs"
              />
            </div>
            <div className="flex items-center justify-between">
              <Label className="text-xs">Thousands separator</Label>
              <Switch
                checked={fmt.thousandsSeparator !== false}
                onCheckedChange={(c) => onChange({ thousandsSeparator: c })}
              />
            </div>
          </div>
        )}

        <Separator />
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Prefix</Label>
            <Input
              value={fmt.prefix || ''}
              onChange={(e) => onChange({ prefix: e.target.value })}
              placeholder="e.g. DOI: "
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Suffix</Label>
            <Input
              value={fmt.suffix || ''}
              onChange={(e) => onChange({ suffix: e.target.value })}
              placeholder="e.g.  mi"
              className="h-8 text-xs"
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Empty shows</Label>
          <Input
            value={fmt.placeholder || ''}
            onChange={(e) => onChange({ placeholder: e.target.value })}
            placeholder="e.g. —"
            className="h-8 text-xs"
          />
        </div>

        {(sample !== undefined || onClear) && (
          <div className="flex items-center justify-between gap-2 pt-1">
            {sample !== undefined ? (
              <p className="text-[11px] text-gray-500 truncate" title={applyFieldFormat(sample, fmt)}>
                Preview: <span className="font-medium text-gray-700">{applyFieldFormat(sample, fmt) || '—'}</span>
              </p>
            ) : <span />}
            {onClear && active && (
              <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-[11px] text-gray-500" onClick={onClear}>
                Clear
              </Button>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
