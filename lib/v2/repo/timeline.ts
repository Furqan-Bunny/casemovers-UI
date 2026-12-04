// Patient timeline for the new UI's live mode, built from the patient's real synced items across boards plus the
// item_updates on each item. Only columns the viewer's config makes visible feed an event (cost, files, dates).
import type { TimelineEvent, TUpdate } from '@/app/ui-preview/_mock/patient';
import type { Viewer } from '../guard';
import { colsOf, colType, fileEntries, rawValue, visibleCols, type PracticeCfg } from './boards';
import { threads } from './updates';

export type LiveTimelineEvent = TimelineEvent & { itemId: string; fileIds: Record<string, string>; canPost: boolean };
export interface TimelineItem { item: Record<string, any>; p: PracticeCfg; b: any; slug: string }

const DATE_RE = /^\d{4}-\d{2}-\d{2}/;
const toIso = (d: unknown): string | null => {
  if (!d) return null;
  const s = String(d);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s}T12:00:00.000Z`;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
};
const num = (v: unknown) => { const n = Number(v); return v === null || v === undefined || v === '' || !Number.isFinite(n) ? undefined : n; };
const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

function statusOf(raw: unknown, slug: string): TimelineEvent['status'] {
  const s = String(raw || '').toLowerCase();
  if (/cancel|no.?show|declin|void/.test(s)) return 'Cancelled';
  if (/schedul|booked|upcoming/.test(s)) return 'Scheduled';
  if (/receiv/.test(s)) return 'Received';
  if (slug === 'records-requests') return 'Pending';
  if (/complete|checked.?in|done|paid|funded|settled|closed/.test(s)) return 'Completed';
  return 'Pending';
}

function visitCategory(name: string): TimelineEvent['category'] {
  if (/\b(mri|x-?ray|ct|cat scan|imaging|ultrasound|radiolog)/i.test(name)) return 'imaging';
  if (/physical therapy|\bpt\b|physiotherap|rehab/i.test(name)) return 'physical_therapy';
  return 'appointment';
}

/**
 * Events for the given items (each with the practice/board it was read through). `updateRows` are item_updates rows
 * (deleted ones excluded) for these items; `liveFiles` the ids of live item_files rows.
 */
export function buildTimeline(v: Viewer, list: TimelineItem[], updateRows: Record<string, any>[], liveFiles: Set<string>, ownAppointmentIds: Set<string>): LiveTimelineEvent[] {
  const byItem = new Map<string, Record<string, any>[]>();
  for (const u of updateRows) {
    const k = `${u.client_id}|${u.item_id}`;
    (byItem.get(k) || byItem.set(k, []).get(k)!).push(u);
  }
  const updatesFor = (it: Record<string, any>): TUpdate[] =>
    threads(v, byItem.get(`${it.client_id}|${it.id}`) || []).map(u => ({ id: u.id, author: u.author, at: u.at, body: u.body, replies: u.replies.map(r => ({ id: r.id, author: r.author, at: r.at, body: r.body })) }));

  const out: LiveTimelineEvent[] = [];
  for (const { item, p, b, slug } of list) {
    if (!p.timelineEnabled) continue;
    const cols = colsOf(p, b, slug);
    const visible = visibleCols(b);
    const fm = p.fieldMappings;
    const val = (c: string) => (visible.includes(c) ? rawValue(item, c, fm) : null);
    const firstOfType = (t: string) => visible.find(c => c !== 'name' && colType(c, cols[c]) === t);
    const statusCol = firstOfType('status');
    const status = statusCol ? val(statusCol) : null;
    const created = toIso(item.monday_created_at) || toIso(item.last_synced_at) || new Date().toISOString();
    const dateCol = firstOfType('date');
    const fileIds: Record<string, string> = {};
    const filesIn = (c: string | undefined) => {
      if (!c || !visible.includes(c)) return null;
      const list = fileEntries(rawValue(item, c, fm), liveFiles);
      list.forEach(f => { fileIds[f.name] = f.fileId; });
      return list.map(f => f.name);
    };
    const fileColOf = (re: RegExp) => visible.find(c => colType(c, cols[c]) === 'file' && re.test(c));
    const base = { itemId: item.id, fileIds, canPost: p.updatesEnabled, source: p.name, passesFilter: true, updates: updatesFor(item) };
    const name = String(item.item_name || '').trim();

    if (slug === 'patients') {
      const doiCol = fm.dateOfInjury && visible.includes(fm.dateOfInjury) ? fm.dateOfInjury : undefined;
      const custom: { label: string; value: string }[] = [];
      if (status) custom.push({ label: 'Case status', value: String(status) });
      const att = val('link_attorney');
      if (att) custom.push({ label: 'Attorney', value: String(att) });
      out.push({ ...base, id: item.id, category: 'milestone', title: 'Case created', date: created, status: 'Completed', custom });
      const doi = doiCol ? toIso(rawValue(item, doiCol, fm)) : null;
      if (doi) out.push({ ...base, id: `${item.id}:doi`, category: 'milestone', title: 'Date of injury', date: doi, status: 'Completed', updates: [], canPost: false });
      continue;
    }

    if (slug === 'appointments') {
      const date = toIso(val(dateCol || 'date')) || created;
      const loc = val('location');
      const prov = val('provider');
      const chargeCol = visible.find(c => colType(c, cols[c]) === 'numbers' && /charge|amount|cost/i.test(c)) || firstOfType('numbers');
      const bills = filesIn(fileColOf(/bill/));
      const records = filesIn(fileColOf(/record|note|report/));
      out.push({
        ...base, id: item.id, category: visitCategory(name), title: name || 'Visit', date, status: statusOf(status, slug),
        facility: { name: loc ? String(loc) : p.name, provider: prov ? String(prov) : undefined },
        cost: chargeCol ? num(val(chargeCol)) : undefined,
        bills: bills ? { received: bills.length > 0, files: bills } : undefined,
        records: records ? { received: records.length > 0, files: records } : undefined,
      });
      continue;
    }

    if (slug === 'billing') {
      const billed = visible.find(c => /billed|charge/i.test(c) && colType(c, cols[c]) === 'numbers');
      const paid = visible.find(c => /paid/i.test(c) && colType(c, cols[c]) === 'numbers');
      const balance = visible.find(c => /balance/i.test(c) && colType(c, cols[c]) === 'numbers');
      const bills = filesIn(fileColOf(/bill/) || firstOfType('file'));
      const custom: { label: string; value: string }[] = [];
      if (status) custom.push({ label: 'Bill status', value: String(status) });
      const pv = paid ? num(val(paid)) : undefined;
      const bv = balance ? num(val(balance)) : undefined;
      if (pv !== undefined) custom.push({ label: 'Paid', value: money(pv) });
      if (bv !== undefined) custom.push({ label: 'Balance', value: money(bv) });
      out.push({
        ...base, id: item.id, category: 'billing', title: name || 'Bill', date: toIso(dateCol ? val(dateCol) : null) || created, status: statusOf(status, slug),
        cost: billed ? num(val(billed)) : undefined, bills: bills ? { received: bills.length > 0, files: bills } : undefined, custom,
      });
      continue;
    }

    if (slug === 'records-requests') {
      const records = filesIn(fileColOf(/record/) || firstOfType('file'));
      const st = statusOf(status, slug);
      out.push({
        ...base, id: item.id, category: 'document', title: name || 'Records request', date: toIso(val(dateCol || 'date_requested')) || created, status: st,
        records: records ? { received: st === 'Received' || records.length > 0, files: records } : undefined,
        custom: status ? [{ label: 'Request status', value: String(status) }] : [],
      });
      continue;
    }

    if (slug === 'funding-batches') {
      const ids: string[] = Array.isArray(item.extra?.subitems) ? item.extra.subitems.map(String) : [];
      const mine = ids.filter(id => ownAppointmentIds.has(`${item.client_id}|${id}`)).length;
      const amountCol = visible.find(c => colType(c, cols[c]) === 'numbers');
      const amount = amountCol ? num(val(amountCol)) : undefined;
      const custom: { label: string; value: string }[] = [];
      if (amount !== undefined) custom.push({ label: 'Batch total', value: money(amount) });
      custom.push({ label: "This patient's appointments", value: `${mine} of ${ids.length}` });
      out.push({
        ...base, id: item.id, category: 'billing', title: `Funding: ${name || 'batch'}`, date: toIso(val(dateCol || 'date_funded')) || created,
        status: statusOf(status, slug), custom,
      });
      continue;
    }

    // Any other board: a note on its first date (or when the item was created).
    out.push({ ...base, id: item.id, category: 'note', title: name || 'Item', date: toIso(dateCol ? val(dateCol) : null) || created, status: statusOf(status, slug),
      custom: status ? [{ label: 'Status', value: String(status) }] : [] });
  }
  // A bill re-states the charges of the visits it covers. When visits carry charges, show the billed
  // amount as a detail on the bill instead of adding it to the case's charges a second time.
  if (out.some(e => e.category !== 'billing' && (e.cost ?? 0) > 0)) {
    for (const e of out) {
      if (e.category === 'billing' && e.cost !== undefined) {
        e.custom = [{ label: 'Billed', value: money(e.cost) }, ...(e.custom ?? [])];
        e.cost = undefined;
      }
    }
  }
  return out.filter(e => DATE_RE.test(e.date)).sort((x, y) => x.date.localeCompare(y.date));
}
