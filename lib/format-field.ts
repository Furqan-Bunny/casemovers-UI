import type { FieldFormatConfig } from '@/lib/types/dashboard';

// Central per-field display formatter. Admin-configured, cosmetic only — never mutates the
// underlying Monday value. Returns a display string. When no config (or type 'auto') is set,
// the raw text is returned unchanged so existing default rendering stays in effect.
//
// Phase 1: applied to board-level columnFormats on the patient page + board tables.

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const pad2 = (n: number) => String(n).padStart(2, '0');

// Parse a value into a Date, tolerating ISO, YYYY-MM-DD, and common date strings.
function parseDate(value: string): Date | null {
  if (!value) return null;
  let d: Date;
  if (value.includes('T')) {
    d = new Date(value);
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    d = new Date(value + 'T00:00:00');
  } else {
    d = new Date(value);
  }
  return isNaN(d.getTime()) ? null : d;
}

function formatDate(d: Date, cfg: FieldFormatConfig): string {
  const yyyy = d.getFullYear();
  const mm = pad2(d.getMonth() + 1);
  const dd = pad2(d.getDate());
  const style = cfg.dateStyle || 'MM/DD/YYYY';

  let datePart: string;
  switch (style) {
    case 'DD/MM/YYYY':
      datePart = `${dd}/${mm}/${yyyy}`;
      break;
    case 'YYYY-MM-DD':
      datePart = `${yyyy}-${mm}-${dd}`;
      break;
    case 'MMM D, YYYY':
      datePart = `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}, ${yyyy}`;
      break;
    case 'MMMM D, YYYY':
      datePart = `${MONTH_LONG[d.getMonth()]} ${d.getDate()}, ${yyyy}`;
      break;
    case 'MM/DD/YYYY':
    default:
      datePart = `${mm}/${dd}/${yyyy}`;
      break;
  }

  if (!cfg.includeTime) return datePart;

  let hours = d.getHours();
  const minutes = pad2(d.getMinutes());
  if (cfg.timeFormat === '24h') {
    return `${datePart} ${pad2(hours)}:${minutes}`;
  }
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${datePart} ${hours}:${minutes} ${ampm}`;
}

function formatNumber(value: string, cfg: FieldFormatConfig): string | null {
  const cleaned = String(value).replace(/[^0-9.-]/g, '');
  if (cleaned === '' || isNaN(Number(cleaned))) return null;
  const num = Number(cleaned);
  const opts: Intl.NumberFormatOptions = {};
  if (typeof cfg.decimals === 'number') {
    opts.minimumFractionDigits = cfg.decimals;
    opts.maximumFractionDigits = cfg.decimals;
  }
  opts.useGrouping = cfg.thousandsSeparator !== false;
  return new Intl.NumberFormat('en-US', opts).format(num);
}

function formatPhone(value: string): string | null {
  const digits = String(value).replace(/\D/g, '');
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 11 && digits.startsWith('1')) {
    const d = digits.slice(1);
    return `+1 (${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  }
  return null;
}

export function applyFieldFormat(raw: string | undefined | null, cfg?: FieldFormatConfig | null): string {
  const value = raw == null ? '' : String(raw);

  // Empty value → placeholder (if provided), else pass through.
  if (value === '' || value === '-') {
    return cfg?.placeholder ?? value;
  }

  if (!cfg || !cfg.type || cfg.type === 'auto' || cfg.type === 'text') {
    // No transform — just apply affixes if the admin set them.
    return withAffixes(value, cfg);
  }

  let out: string | null = null;
  switch (cfg.type) {
    case 'date': {
      const d = parseDate(value);
      out = d ? formatDate(d, cfg) : null;
      break;
    }
    case 'number': {
      out = formatNumber(value, cfg);
      break;
    }
    case 'currency': {
      const n = formatNumber(value, { ...cfg, decimals: cfg.decimals ?? 2 });
      out = n === null ? null : `${cfg.currencySymbol || '$'}${n}`;
      break;
    }
    case 'phone': {
      out = formatPhone(value);
      break;
    }
  }

  // If the value couldn't be parsed for the chosen type, fall back to the raw value.
  return withAffixes(out ?? value, cfg);
}

function withAffixes(value: string, cfg?: FieldFormatConfig | null): string {
  if (!cfg) return value;
  const prefix = cfg.prefix || '';
  const suffix = cfg.suffix || '';
  return `${prefix}${value}${suffix}`;
}
