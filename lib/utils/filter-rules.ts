// Shared timeline / board filter engine.
// Portable version of the proven filter logic used by the dashboard widgets
// (app/api/stakeholder/widgets/data/route.ts) so the timeline can reuse the
// exact same operators. Self-contained: no external deps, safe to import from
// any API route.

export type FilterOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'is_empty'
  | 'is_not_empty'
  | 'is_checked'
  | 'is_unchecked'
  | 'is_today'
  | 'is_this_week'
  | 'is_this_month'
  | 'is_past'
  | 'is_future'
  | 'is_before'
  | 'is_after'
  | 'greater_than'
  | 'less_than'
  | 'updated_within_days'
  | 'not_updated_within_days';

export interface FilterRule {
  columnId: string;
  operator: FilterOperator;
  value: string;
  // Denormalized column display name, stored so the timeline can show a
  // human-readable summary ("Patient Seen is checked") without a column lookup.
  columnTitle?: string;
}

// Operators that don't need a value entered by the user.
export const NO_VALUE_OPERATORS: FilterOperator[] = [
  'is_empty', 'is_not_empty', 'is_checked', 'is_unchecked',
  'is_today', 'is_this_week', 'is_this_month', 'is_past', 'is_future',
];

// Per-board filter config stored on the timeline configuration.
export interface BoardFilterConfig {
  rules: FilterRule[];
  logic?: 'and' | 'or';
}

// Extract the visible text of a Monday column value (mirrors widgets route).
export function getColumnText(item: any, columnId: string): string {
  const col = item?.column_values?.find((cv: any) => cv.id === columnId);
  if (!col) return '';
  // Monday.com sometimes returns the literal string "null" for empty columns
  if (col.text && col.text !== '' && col.text !== 'null') return col.text;
  if (col.display_value && col.display_value !== '' && col.display_value !== 'null') return col.display_value;
  // StatusValue inline label (from ... on StatusValue { label })
  if (col.label && col.label !== '' && col.label !== 'null') return col.label;
  if (col.value && col.value !== '' && col.value !== 'null') {
    try {
      const parsed = JSON.parse(col.value);
      if (typeof parsed === 'string' && parsed !== '') return parsed;
      if (parsed.text && parsed.text !== '') return parsed.text;
      if (parsed.label && parsed.label !== '') return parsed.label;
      // File columns store { files: [...] } — return a non-empty marker when files
      // exist so is_empty / is_not_empty work correctly on file-type columns.
      if (Array.isArray(parsed.files)) return parsed.files.length > 0 ? `${parsed.files.length} file(s)` : '';
    } catch {
      return col.value;
    }
  }
  return '';
}

// Read the boolean state of a Monday checkbox column.
export function getCheckboxState(item: any, columnId: string): boolean {
  const col = item?.column_values?.find((cv: any) => cv.id === columnId);
  if (!col?.value || col.value === 'null') return false;
  try {
    const parsed = JSON.parse(col.value);
    return parsed?.checked === true || parsed?.checked === 'true';
  } catch {
    return false;
  }
}

// Parse a Monday date string (YYYY-MM-DD or YYYY-MM-DD HH:mm) to a Date.
export function parseDate(text: string): Date | null {
  if (!text || text.trim() === '' || text === 'null' || text === '-') return null;
  const trimmed = text.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})(?:\s+\d{2}:\d{2}(?::\d{2})?)?/);
  if (!match) return null;
  const d = new Date(trimmed);
  return isNaN(d.getTime()) ? null : d;
}

// Apply a single filter rule to a list of Monday items.
export function applyFilterRule(items: any[], rule: FilterRule): any[] {
  if (!rule || !rule.columnId) return items;

  return items.filter(item => {
    const val = getColumnText(item, rule.columnId);

    switch (rule.operator) {
      case 'equals':
        return val.toLowerCase() === (rule.value || '').toLowerCase();
      case 'not_equals':
        return val.toLowerCase() !== (rule.value || '').toLowerCase();
      case 'contains':
        return val.toLowerCase().includes((rule.value || '').toLowerCase());
      case 'not_contains':
        return !val.toLowerCase().includes((rule.value || '').toLowerCase());
      case 'is_empty':
        return !val || val.trim() === '' || val === '-' || val === 'null';
      case 'is_not_empty':
        return !!val && val.trim() !== '' && val !== '-' && val !== 'null';
      case 'is_checked':
        return getCheckboxState(item, rule.columnId);
      case 'is_unchecked':
        return !getCheckboxState(item, rule.columnId);
      case 'is_today': {
        const d = parseDate(val);
        if (!d) return false;
        const today = new Date();
        return d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate();
      }
      case 'is_this_week': {
        const d = parseDate(val);
        if (!d) return false;
        const now = new Date();
        // Monday as start of week
        const day = now.getDay();
        const diffToMonday = day === 0 ? 6 : day - 1;
        const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMonday);
        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);
        sunday.setHours(23, 59, 59, 999);
        return d >= monday && d <= sunday;
      }
      case 'is_this_month': {
        const d = parseDate(val);
        if (!d) return false;
        const now = new Date();
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
      }
      case 'is_past': {
        const d = parseDate(val);
        if (!d) return false;
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        return d < startOfToday;
      }
      case 'is_future': {
        const d = parseDate(val);
        if (!d) return false;
        const startOfTomorrow = new Date();
        startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);
        startOfTomorrow.setHours(0, 0, 0, 0);
        return d >= startOfTomorrow;
      }
      case 'is_before': {
        const d = parseDate(val);
        const target = parseDate(rule.value);
        if (!d || !target) return false;
        return d < target;
      }
      case 'is_after': {
        const d = parseDate(val);
        const target = parseDate(rule.value);
        if (!d || !target) return false;
        return d > target;
      }
      case 'greater_than': {
        const num = parseFloat(val);
        const target = parseFloat(rule.value);
        if (isNaN(num) || isNaN(target)) return false;
        return num > target;
      }
      case 'less_than': {
        const num = parseFloat(val);
        const target = parseFloat(rule.value);
        if (isNaN(num) || isNaN(target)) return false;
        return num < target;
      }
      case 'updated_within_days': {
        const days = Number(rule.value);
        if (isNaN(days) || days <= 0) return true; // invalid N: don't filter
        const d = rule.columnId === '__updated_at__'
          ? (item?.updated_at ? new Date(item.updated_at) : null)
          : parseDate(val);
        const now = Date.now();
        const cutoff = now - days * 86400000;
        if (!d || isNaN(d.getTime())) return false;
        const t = d.getTime();
        return t >= cutoff && t <= now;
      }
      case 'not_updated_within_days': {
        const days = Number(rule.value);
        if (isNaN(days) || days <= 0) return true; // invalid N: don't filter
        const d = rule.columnId === '__updated_at__'
          ? (item?.updated_at ? new Date(item.updated_at) : null)
          : parseDate(val);
        const now = Date.now();
        const cutoff = now - days * 86400000;
        // Missing/empty/unparseable date => hasn't been updated in the window => matches.
        if (!d || isNaN(d.getTime())) return true;
        return !(d.getTime() >= cutoff);
      }
      default:
        return true;
    }
  });
}

// Apply a board filter config (multiple rules, AND/OR) to a list of items.
// A rule with no columnId is ignored. Empty/absent config => items unchanged.
export function applyBoardFilter(items: any[], config?: BoardFilterConfig | null): any[] {
  if (!config) return items;
  const rules = (config.rules || []).filter(r => r && r.columnId);
  if (rules.length === 0) return items;

  if ((config.logic || 'and') === 'or') {
    const matchedIds = new Set<string>();
    for (const rule of rules) {
      for (const item of applyFilterRule(items, rule)) matchedIds.add(item.id);
    }
    return items.filter(item => matchedIds.has(item.id));
  }

  // AND: chain the rules
  let result = items;
  for (const rule of rules) {
    result = applyFilterRule(result, rule);
  }
  return result;
}

// Whether a board filter config has at least one usable rule.
export function boardFilterHasRules(config?: BoardFilterConfig | null): boolean {
  return !!config && (config.rules || []).some(r => r && r.columnId);
}

// ---------------------------------------------------------------------------
// Grouped multi-condition security filter ("match_conditions").
// Model: an item passes when EVERY group matches, and a group matches when AT
// LEAST ONE of its conditions matches — i.e. AND across groups, OR within a
// group (conjunctive normal form). This expresses e.g.
//   Referral Source = Movedocs  AND  (Medical Practice ∈ {A,B,C} OR Appt Type = Pre-Op)
// as two groups: [ {Referral=Movedocs} ], [ {MP=A},{MP=B},{MP=C},{ApptType=Pre-Op} ].
// A group with logic 'and' (optional) requires ALL its conditions instead.
// ---------------------------------------------------------------------------
export interface ConditionGroup {
  logic?: 'and' | 'or'; // within-group combinator (default 'or')
  conditions: FilterRule[];
}

export interface MatchConditionsConfig {
  groups: ConditionGroup[];
}

// Equality that also understands board_relation / mirror / status columns, whose
// visible value lives in display_value (often a comma-separated list of linked
// item names) — mirrors lib/monday-query-helpers.matchColumnValue but stays
// dependency-free so this engine is importable from any route.
function equalsColumnValue(item: any, columnId: string, value: string): boolean {
  const col = item?.column_values?.find((cv: any) => cv.id === columnId);
  const want = (value || '').trim().toLowerCase();
  if (!col || want === '') return false;

  const display = (col.display_value || '').trim().toLowerCase();
  if (display) {
    if (display === want) return true;
    if (display.split(',').some((p: string) => p.trim() === want)) return true;
  }
  if (Array.isArray(col.linked_items)) {
    if (col.linked_items.some((li: any) => String(li?.name || '').trim().toLowerCase() === want)) return true;
  }
  const text = (col.text || '').trim().toLowerCase();
  if (text && text !== 'null') {
    if (text === want) return true;
    if (text.split(',').some((p: string) => p.trim() === want)) return true;
  }
  if (col.label && String(col.label).trim().toLowerCase() === want) return true;
  if (col.value && col.value !== 'null') {
    try {
      const parsed = JSON.parse(col.value);
      if (typeof parsed === 'string' && parsed.trim().toLowerCase() === want) return true;
      if (parsed?.label && String(parsed.label).trim().toLowerCase() === want) return true;
      if (Array.isArray(parsed?.chosenValues) && parsed.chosenValues.some((c: any) => String(c?.name || '').trim().toLowerCase() === want)) return true;
    } catch { /* not JSON */ }
  }
  return false;
}

// Does a single condition match one item? 'equals'/'not_equals' use the
// relation-aware comparison above; everything else reuses applyFilterRule so all
// operators (dates, empty, contains, checkbox, …) behave identically to widgets.
function conditionMatches(item: any, condition: FilterRule): boolean {
  if (!condition || !condition.columnId) return true; // incomplete rule = ignored (no-op)
  if (condition.operator === 'equals') return equalsColumnValue(item, condition.columnId, condition.value);
  if (condition.operator === 'not_equals') {
    // Only exclude when the column is present; an item missing the column isn't a match to negate.
    const col = item?.column_values?.find((cv: any) => cv.id === condition.columnId);
    return col ? !equalsColumnValue(item, condition.columnId, condition.value) : true;
  }
  return applyFilterRule([item], condition).length > 0;
}

// Does an item satisfy the whole grouped config? AND across groups, group logic
// (default OR) within each. Empty groups / empty config => matches (no-op), so a
// half-built filter never hides everything.
export function itemMatchesConditions(item: any, config?: MatchConditionsConfig | null): boolean {
  const groups = (config?.groups || []).filter(g => g && (g.conditions || []).some(c => c && c.columnId));
  if (groups.length === 0) return true;
  return groups.every(group => {
    const conditions = (group.conditions || []).filter(c => c && c.columnId);
    if (conditions.length === 0) return true;
    return (group.logic || 'or') === 'and'
      ? conditions.every(c => conditionMatches(item, c))
      : conditions.some(c => conditionMatches(item, c));
  });
}

// Filter a list of items through the grouped config.
export function applyMatchConditions(items: any[], config?: MatchConditionsConfig | null): any[] {
  if (!matchConditionsHasRules(config)) return items;
  return items.filter(item => itemMatchesConditions(item, config));
}

// Whether the grouped config has at least one usable condition.
export function matchConditionsHasRules(config?: MatchConditionsConfig | null): boolean {
  return !!config && (config.groups || []).some(g => g && (g.conditions || []).some(c => c && c.columnId));
}

// Every distinct column id referenced by the grouped config — so routes can make
// sure those columns are fetched (they may not otherwise be in visibleColumns).
export function matchConditionsColumnIds(config?: MatchConditionsConfig | null): string[] {
  const ids = new Set<string>();
  for (const g of (config?.groups || [])) {
    for (const c of (g?.conditions || [])) {
      if (c?.columnId && c.columnId !== '__updated_at__') ids.add(c.columnId);
    }
  }
  return Array.from(ids);
}

// Human-readable label for an operator (used in timeline filter summaries).
const OPERATOR_LABELS: Record<string, string> = {
  equals: 'is',
  not_equals: 'is not',
  contains: 'contains',
  not_contains: "doesn't contain",
  is_empty: 'is empty',
  is_not_empty: 'is not empty',
  is_checked: 'is checked',
  is_unchecked: 'is unchecked',
  is_today: 'is today',
  is_this_week: 'is this week',
  is_this_month: 'is this month',
  is_past: 'is in the past',
  is_future: 'is in the future',
  is_before: 'is before',
  is_after: 'is after',
  greater_than: '>',
  less_than: '<',
  updated_within_days: 'updated within last (days)',
  not_updated_within_days: 'not updated in last (days)',
};

// Build a short human-readable description of a single rule, e.g. "Patient Seen is checked".
export function describeFilterRule(rule: FilterRule): string {
  const col = rule.columnTitle || rule.columnId;
  const op = OPERATOR_LABELS[rule.operator] || rule.operator;
  const needsValue = !NO_VALUE_OPERATORS.includes(rule.operator);
  return needsValue && rule.value ? `${col} ${op} ${rule.value}` : `${col} ${op}`;
}

// Build a description of a whole board filter, e.g. "Patient Seen is checked AND Status is Done".
export function describeBoardFilter(config?: BoardFilterConfig | null): string {
  if (!config) return '';
  const rules = (config.rules || []).filter(r => r && r.columnId);
  if (rules.length === 0) return '';
  const joiner = (config.logic || 'and') === 'or' ? ' OR ' : ' AND ';
  return rules.map(describeFilterRule).join(joiner);
}
