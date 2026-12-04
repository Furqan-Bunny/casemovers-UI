// Patient page for the new UI's live mode. A "patient" is a synced Monday item the viewer may see
// (normally a Patients-board item); the other tabs show the items of the viewer's boards that belong
// to the same patient (same item id, or patientName = the patient's name) at practices in scope, plus the
// funding batches that contain the patient's appointments.
// Only columns the viewer's config makes visible are returned (everything goes through toRow()).
//
// Everything comes from AWS: items, files (item_files), updates (item_updates), the timeline (built from the items and
// their updates) and the people who can be @mentioned. The whole page is read in ONE database round trip (plus the
// cached viewer/config lookups), because every round trip is slow from a dev machine.
import { one, q } from '../db';
import { type Viewer } from '../guard';
import type { PreviewBoard } from '@/app/ui-preview/_mock/data';
import type { PatientProfile, PRow, SavedFilter } from '@/app/ui-preview/_mock/patient';
import {
  actorFor, attachSubitems, phiLogMany, rowFilter, type RowCheck, boardIdOf, boardShape, colsOf, colTitle, colType, editableCols, indexPatients, pairKeys, practiceConfigs, rawValue,
  savedFiltersBySlug, statusOpts, toRow, viewerSlugs, visibleCols, type LiveRow, type Meta, type PracticeCfg,
} from './boards';
import { threads, type LiveUpdate, type MentionPerson } from './updates';
import { buildTimeline, type LiveTimelineEvent, type TimelineItem } from './timeline';

export interface LiveOverviewField { key: string; label: string; type: 'text' | 'long_text' | 'date' | 'status' | 'money' | 'number' | 'email' | 'phone' | 'dropdown' | 'checkbox'; editable?: boolean; options?: string[] }
export interface LiveOverviewSection { id: string; title: string; icon: 'briefcase' | 'user' | 'scale' | 'dollar' | 'stethoscope'; tone: 'blue' | 'emerald' | 'violet' | 'amber' | 'rose'; fields: LiveOverviewField[] }

export interface LivePatient {
  patient: PatientProfile;
  slugs: string[];
  boards: Record<string, { board: PreviewBoard; searchable: string[]; statusOptions: Record<string, string[]> }>;
  rows: Record<string, PRow[]>;
  practices: string[];
  primaryPractice: string;
  savedFilters: Record<string, SavedFilter[]>;
  overview: { sections: LiveOverviewSection[]; values: Record<string, any>; targets: Record<string, { slug: string; itemId: string; col: string }> } | null;
  timelineEnabled: boolean;
  updatesEnabled: boolean;
  /** Updates on the patient's Patients-board item(s), newest first. */
  updates: LiveUpdate[];
  /** Item new updates are posted to (the patient's own Patients-board item, else the page's item). null = updates are off. */
  updatesItemId: string | null;
  timeline: LiveTimelineEvent[];
  /** People who can be @mentioned: active staff, attorneys and external users of the patient's practices, and the practices. */
  people: MentionPerson[];
  me: { name: string; role: string };
}

const ICONS = new Set(['briefcase', 'user', 'scale', 'dollar', 'stethoscope']);
const TONES = new Set(['blue', 'emerald', 'violet', 'amber', 'rose']);
const MONEY = /charge|billed|paid|balance|amount|limit/i;
const ROLE_NAMES: Record<string, string> = { medical: 'Practice admin', internal: 'Staff', provider: 'Provider', 'non-provider': 'Staff', attorney: 'Attorney', 'company-admin': 'Company admin' };

const sum = (rows: LiveRow[], test: RegExp) => {
  let found = false;
  let total = 0;
  for (const r of rows) for (const k of Object.keys(r)) {
    if (k.startsWith('numbers') && test.test(k) && typeof r[k] === 'number') { found = true; total += r[k]; }
  }
  return found ? total : null;
};

/**
 * One statement: the anchor item (checked against the viewer's boards), every item of the same patient, the funding
 * batches holding the patient's appointments, their updates and live files, and the people who can be mentioned.
 * The board row filters (filterConfig) are applied in JS afterwards with the shared rowFilter() from boards.ts.
 */
const PAGE_SQL = `
WITH anchor AS (
  SELECT id, client_id, board_id, item_name, fields FROM synced_board_items
   WHERE id = $1 AND client_id || '|' || board_id = ANY($2)
   ORDER BY (client_id || '|' || board_id = ANY($3)) DESC LIMIT 1
), k AS (
  SELECT lower(trim(CASE WHEN a.client_id || '|' || a.board_id = ANY($3) THEN a.item_name
                         ELSE coalesce(nullif(trim(a.fields->>'patientName'), ''), a.item_name) END)) AS k FROM anchor a
), mine AS (
  SELECT s.* FROM synced_board_items s, k
   WHERE s.client_id || '|' || s.board_id = ANY($2)
     AND (s.id = $1 OR (coalesce(k.k, '') <> '' AND (lower(trim(s.fields->>'patientName')) = k.k
          OR (s.client_id || '|' || s.board_id = ANY($3) AND lower(trim(s.item_name)) = k.k))))
   LIMIT 3000
), batches AS (
  SELECT f.* FROM synced_board_items f
   WHERE f.client_id || '|' || f.board_id = ANY($4)
     AND NOT EXISTS (SELECT 1 FROM mine m WHERE m.id = f.id AND m.board_id = f.board_id)
     AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(f.extra->'subitems') = 'array' THEN f.extra->'subitems' ELSE '[]'::jsonb END) x(id)
                   JOIN mine m ON m.id = x.id AND m.client_id = f.client_id)
   LIMIT 500
), allit AS (SELECT * FROM mine UNION ALL SELECT * FROM batches
), practices AS (SELECT DISTINCT client_id FROM allit
)
SELECT
  (SELECT row_to_json(anchor) FROM anchor) AS anchor,
  (SELECT coalesce(json_agg(i), '[]'::json) FROM allit i) AS items,
  (SELECT coalesce(json_agg(u), '[]'::json) FROM item_updates u JOIN allit i ON i.id = u.item_id AND i.board_id = u.board_id AND i.client_id = u.client_id
    WHERE u.deleted_at IS NULL) AS updates,
  (SELECT coalesce(json_agg(f.id), '[]'::json) FROM item_files f JOIN allit i ON i.id = f.item_id AND i.board_id = f.board_id AND i.client_id = f.client_id
    WHERE f.deleted_at IS NULL) AS files,
  (SELECT coalesce(json_agg(p ORDER BY lower(p.name)), '[]'::json) FROM (
     SELECT DISTINCT ON (lower(x.name)) x.id, x.name, x.role FROM (
       SELECT iu.id, iu.name, coalesce(nullif(iu.display_role, ''), initcap(replace(coalesce(iu.role, 'staff'), '-', ' '))) AS role
         FROM internal_users iu WHERE iu.status = 'active' AND iu.locked_at IS NULL AND iu.client_id IN (SELECT client_id FROM practices)
       UNION ALL
       SELECT at.id, at.name, 'Attorney' FROM attorneys at
        WHERE at.status = 'active' AND at.locked_at IS NULL
          AND (at.client_id IN (SELECT client_id FROM practices) OR EXISTS (
                SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(at.clients) = 'array' THEN at.clients ELSE '[]'::jsonb END) c WHERE c->>'clientId' IN (SELECT client_id FROM practices)))
       UNION ALL
       SELECT eu.id, eu.name, coalesce(nullif(eu.display_role, ''), nullif(eu.custom_role_label, ''), initcap(replace(coalesce(eu.role, 'external'), '_', ' ')))
         FROM external_users eu
        WHERE eu.status = 'active' AND eu.locked_at IS NULL
          AND (eu.client_id IN (SELECT client_id FROM practices) OR EXISTS (
                SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(eu.clients) = 'array' THEN eu.clients ELSE '[]'::jsonb END) c WHERE c->>'clientId' IN (SELECT client_id FROM practices)))
       UNION ALL
       SELECT c.id, c.name, 'Practice' FROM clients c WHERE c.id IN (SELECT client_id FROM practices)
     ) x WHERE coalesce(trim(x.name), '') <> '' ORDER BY lower(x.name), x.id
   ) p) AS people`;

export async function loadPatient(v: Viewer, patientId: string, meta?: Meta): Promise<LivePatient | null> {
  if (!patientId || patientId.length > 200) return null;
  const a = await actorFor(v);
  const pcs = await practiceConfigs(a);
  const pairs = pcs.flatMap(p => p.boards.map(b => ({ p, b, slug: String(b.boardSlug), boardId: boardIdOf(b, String(b.boardSlug)) })));
  if (!pairs.length) return null;
  const keyOf = (clientId: string, boardId: string) => `${clientId}|${boardId}`;
  const pairByKey = new Map<string, (typeof pairs)[number]>();
  for (const x of pairs) if (!pairByKey.has(keyOf(x.p.id, x.boardId))) pairByKey.set(keyOf(x.p.id, x.boardId), x);
  const keysFor = (slug: string) => pairKeys(pairs.filter(x => x.slug === slug));
  const slugs = await viewerSlugs(a, pcs);

  // The saved filters do not depend on the patient: read them alongside the page statement.
  const [data, savedFilters] = await Promise.all([
    one<{ anchor: Record<string, any> | null; items: Record<string, any>[]; updates: Record<string, any>[]; files: string[]; people: MentionPerson[] }>(PAGE_SQL, [
      patientId, pairKeys(pairs), keysFor('patients'), keysFor('funding-batches'),
    ]),
    savedFiltersBySlug(v, slugs),
  ]);
  const anchor = data?.anchor;
  const anchorPair = anchor ? pairByKey.get(keyOf(anchor.client_id, anchor.board_id)) : undefined;
  if (!data || !anchor || !anchorPair) return null;
  const name = String(anchorPair.slug === 'patients' ? anchor.item_name : anchor.fields?.patientName || anchor.item_name || '').trim();
  const liveFiles = new Set<string>(data.files || []);

  // Each item with the (practice, board) it was read through, kept only when it passes that board's row filter.
  const checks = new Map<string, RowCheck | null>();
  const passes = (pr: (typeof pairs)[number], item: Record<string, any>) => {
    const k = keyOf(pr.p.id, pr.boardId);
    if (!checks.has(k)) checks.set(k, rowFilter(a, pr.p, pr.b));
    const f = checks.get(k);
    return !f || f(item);
  };
  const list: TimelineItem[] = [];
  for (const item of data.items || []) {
    const pr = pairByKey.get(keyOf(item.client_id, item.board_id));
    if (pr && passes(pr, item)) list.push({ item, p: pr.p, b: pr.b, slug: pr.slug });
  }
  // The patient must be visible to this viewer on the Patients board (when they have one); otherwise the anchor
  // item itself must pass its board's filter. Anything else is a 404.
  const hasPatientsBoard = pairs.some(x => x.slug === 'patients');
  const visible = hasPatientsBoard
    ? list.some(x => x.slug === 'patients' && (anchorPair.slug !== 'patients' || (x.item.id === anchor.id && x.p.id === anchor.client_id)))
    : list.some(x => x.item.id === anchor.id && x.p.id === anchor.client_id);
  if (!visible) return null;
  const listed = new Set(list.map(x => `${x.item.client_id}|${x.item.board_id}|${x.item.id}`));
  const pIndex = indexPatients(list.filter(x => x.slug === 'patients').map(x => x.item as { id: string; client_id: string; item_name: string }));

  const rows: Record<string, PRow[]> = Object.fromEntries(slugs.map(s => [s, []]));
  const entriesBySlug: Record<string, { p: PracticeCfg; b: any }[]> = Object.fromEntries(slugs.map(s => [s, []]));
  for (const x of pairs) entriesBySlug[x.slug]?.push({ p: x.p, b: x.b });
  const sorted = [...list].sort((x, y) => String(y.item.monday_updated_at || '').localeCompare(String(x.item.monday_updated_at || '')));
  for (const { item, p, b, slug } of sorted) {
    const r = toRow(item, slug, p, b, pIndex, liveFiles) as PRow;
    r._cross = p.id !== anchorPair.p.id;
    r._gated = [];
    (rows[slug] ||= []).push(r);
  }
  const ownAppts = list.filter(x => x.slug === 'appointments');
  if (rows['funding-batches']?.length) attachSubitems(rows['funding-batches'], ownAppts.map(x => x.item), pIndex);

  const boards: LivePatient['boards'] = {};
  for (const s of slugs) {
    const shape = boardShape(s, entriesBySlug[s]);
    boards[s] = { board: shape.board, searchable: shape.searchable, statusOptions: statusOpts(shape.board, rows[s], entriesBySlug[s]) };
  }

  // Header/profile: the patient's own Patients-board item (raw values, but only columns visible to this viewer).
  const ownItem = list.find(x => x.slug === 'patients' && x.item.id === anchor.id && x.p.id === anchorPair.p.id)
    || list.find(x => x.slug === 'patients' && x.p.id === anchorPair.p.id) || null;
  const fm = (ownItem?.p ?? anchorPair.p).fieldMappings;
  const ownVal = (col: string | undefined) => {
    if (!ownItem || !col || !visibleCols(ownItem.b).includes(col)) return null;
    const v2 = rawValue(ownItem.item, col, ownItem.p.fieldMappings);
    return v2 === '' || v2 === undefined ? null : v2;
  };
  const ownCols = ownItem ? colsOf(ownItem.p, ownItem.b, 'patients') : {};
  const colOfType = (t: string, re?: RegExp) => (ownItem ? visibleCols(ownItem.b).find(c => colType(c, ownCols[c]) === t && (!re || re.test(`${c} ${ownCols[c]?.title || ''}`))) : undefined);
  const ownRows = (s: string) => ((rows[s] || []) as LiveRow[]).filter(r => !(r as PRow)._cross);
  const billed = sum(ownRows('billing'), /billed|charge/);
  const charges = billed ?? sum(ownRows('appointments'), /charge/);
  const paid = sum(ownRows('billing'), /paid/);
  const balance = sum(ownRows('billing'), /balance/) ?? (charges != null && paid != null ? charges - paid : null);

  // Visits: dates and providers of this practice's appointments for the patient.
  const today = new Date().toISOString().slice(0, 10);
  const appts = ownAppts.filter(x => x.p.id === anchorPair.p.id).map(x => {
    const vis = visibleCols(x.b);
    const status = String(rawValue(x.item, 'status', x.p.fieldMappings) || '');
    return { date: vis.includes('date') ? String(rawValue(x.item, 'date', x.p.fieldMappings) || '') : '', provider: vis.includes('provider') ? String(rawValue(x.item, 'provider', x.p.fieldMappings) || '') : '', status };
  }).filter(x => /^\d{4}-\d{2}-\d{2}/.test(x.date));
  const past = appts.filter(x => x.date <= today && !/cancel|no.?show/i.test(x.status)).sort((x, y) => y.date.localeCompare(x.date));
  const next = appts.filter(x => x.date > today && !/cancel|no.?show/i.test(x.status)).sort((x, y) => x.date.localeCompare(y.date));
  const recordFiles = ownRows('records-requests').reduce((n, r) => n + Object.values(r).filter(Array.isArray).reduce((m, arr: any) => m + arr.filter((f: any) => f?.fileId).length, 0), 0);
  const funded = ownRows('funding-batches').length
    ? (rows['funding-batches'] as PRow[]).filter(r => !r._cross && /fund/i.test(String(r.status || ''))).reduce((s2, r) => s2 + ((r.subitems as any[]) || []).reduce((m, x) => m + (Number(x.amount) || 0), 0), 0)
    : null;

  const s = (x: unknown) => (x == null ? '' : String(x));
  const n = (x: number | null) => x as unknown as number;
  const patient: PatientProfile = {
    id: anchor.id, name: name || 'Unnamed item', status: s(ownVal(fm.status || 'status')),
    doi: s(ownVal(fm.dateOfInjury)), attorney: s(ownVal('link_attorney') ?? ownVal(colOfType('text', /attorney|lawyer/i))), firm: '',
    charges: n(charges), visits: rows.appointments ? ownRows('appointments').length : n(null), records: rows['records-requests'] ? recordFiles : n(null),
    updated: s(ownItem?.item.monday_updated_at ?? anchor.monday_updated_at ?? ''), caseId: s((ownItem?.item ?? anchor).monday_item_id || String((ownItem?.item ?? anchor).id).replace(/^monday_/, '')),
    dob: s(ownVal('text_dob') ?? ownVal(fm.dateOfBirth) ?? ownVal(colOfType('date', /birth|dob/i))), phone: s(ownVal('phone') ?? ownVal(colOfType('phone'))),
    email: s(ownVal(colOfType('email', /^email|patient|e-?mail/i))),
    address: '', language: '', injuryType: '', accidentLocation: '', claimNumber: '', insurer: '', policyLimit: n(null),
    paid: n(paid), balance: n(balance), funded: n(funded), provider: past[0]?.provider || next[0]?.provider || '',
    nextAppt: next[0] ? `${next[0].date.slice(0, 10)}T12:00:00.000Z` : '', lastVisit: past[0] ? `${past[0].date.slice(0, 10)}T12:00:00.000Z` : '', notes: '',
    practice: anchorPair.p.name, referral: s(ownVal('referralSource')),
  };

  // Overview sections from the practice's overviewConfig ("<boardId>:<columnId>" entries).
  let overview: LivePatient['overview'] = null;
  const oc = anchorPair.p.overviewConfig;
  if (oc?.enabled && Array.isArray(oc.sections)) {
    const values: Record<string, any> = {};
    const targets: Record<string, { slug: string; itemId: string; col: string }> = {};
    const sections: LiveOverviewSection[] = [...oc.sections].sort((x: any, y: any) => (x.order ?? 0) - (y.order ?? 0)).map((sec: any) => {
      const fields: LiveOverviewField[] = [];
      for (const ref of Array.isArray(sec.columns) ? sec.columns : []) {
        const [boardId, c] = String(ref).split(':');
        const pb = anchorPair.p.boards.find(b => boardIdOf(b, String(b.boardSlug)) === boardId);
        if (!pb || !c || !visibleCols(pb).includes(c)) continue; // not visible to this viewer
        const slug = String(pb.boardSlug);
        const cm = colsOf(anchorPair.p, pb, slug);
        const r = ownRows(slug)[0] as PRow | undefined;
        const k = `${slug}:${c}`;
        const t = colType(c, cm[c]);
        if (t === 'file') continue;
        const opts = boards[slug]?.statusOptions?.[c];
        const editable = !!r && editableCols(pb, cm).includes(c);
        const type: LiveOverviewField['type'] = t === 'date' ? 'date' : t === 'numbers' ? (MONEY.test(c) || cm[c]?.settings?.unit === '$' ? 'money' : 'number') : t === 'checkbox' ? 'checkbox'
          : t === 'email' ? 'email' : t === 'phone' ? 'phone' : t === 'status' ? (editable && opts?.length ? 'dropdown' : 'status') : cm[c]?.type === 'long_text' ? 'long_text' : 'text';
        fields.push({ key: k, label: colTitle(c, pb, anchorPair.p.fieldMappings, slug, cm[c]), type, editable: editable || undefined, options: type === 'dropdown' ? opts : undefined });
        values[k] = r ? r[c] : null;
        if (editable && r) targets[k] = { slug, itemId: r.id, col: c };
      }
      return {
        id: String(sec.id || sec.title), title: String(sec.title || 'Details'),
        icon: ICONS.has(sec.icon) ? sec.icon : 'briefcase', tone: TONES.has(sec.color) ? sec.color : 'blue', fields,
      } as LiveOverviewSection;
    }).filter(x => x.fields.length);
    if (sections.length) overview = { sections, values, targets };
  }

  // Updates tab: the patient's Patients-board item(s) (other practices' too when the viewer works with several).
  const updEnabled = new Set(pcs.filter(p => p.updatesEnabled).map(p => p.id));
  const patientItems = list.filter(x => x.slug === 'patients');
  const updItems = new Set((patientItems.length ? patientItems : list.filter(x => x.item.id === anchor.id)).filter(x => updEnabled.has(x.p.id)).map(x => `${x.item.client_id}|${x.item.id}`));
  const allUpdates = (data.updates || []).filter(u => updEnabled.has(u.client_id) && listed.has(`${u.client_id}|${u.board_id}|${u.item_id}`));
  const updates = threads(v, allUpdates.filter(u => updItems.has(`${u.client_id}|${u.item_id}`)));
  const postTo = (ownItem && updEnabled.has(ownItem.p.id) ? ownItem.item.id : null) ?? (updEnabled.has(anchorPair.p.id) ? anchor.id : null);

  const timeline = buildTimeline(v, list, allUpdates, liveFiles, new Set(ownAppts.map(x => `${x.item.client_id}|${x.item.id}`)));

  const practices = Array.from(new Set(Object.values(rows).flat().map(r => r._practice)));
  const logExtra = { boardId: anchor.board_id, itemCount: list.length, practices: Array.from(new Set(list.map(x => x.p.id))) };
  await phiLogMany(a, [
    { action: 'view_patient', clientId: anchor.client_id, resourceId: anchor.id, resource: 'patient', resourceType: 'patient', description: 'Viewed patient record', extra: logExtra },
    ...(updEnabled.has(anchor.client_id) ? [{ action: 'view_updates', clientId: anchor.client_id, resourceId: anchor.id, resource: 'patient', resourceType: 'patient', description: 'Viewed patient updates', extra: logExtra }] : []),
  ], meta);
  return {
    patient, slugs, boards, rows, practices: practices.length ? practices : [anchorPair.p.name], primaryPractice: anchorPair.p.name,
    savedFilters: savedFilters as Record<string, SavedFilter[]>, overview,
    timelineEnabled: anchorPair.p.timelineEnabled, updatesEnabled: anchorPair.p.updatesEnabled,
    updates, updatesItemId: postTo, timeline, people: data.people || [],
    me: { name: v.name || v.email, role: ROLE_NAMES[v.role] || '' },
  };
}
