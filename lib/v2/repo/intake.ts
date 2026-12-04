// Intake forms: intake_form_configs (id = clientId, pages = FormPage[] from types/intake.ts) and
// clients.intake_sms_enabled. The builder edits one language at a time with plain strings
// (FormState in _components/setup/intake-builder.tsx); this maps to and from the stored
// translatable shape, keeping other languages' text where the default-language text is unchanged.
import { one, q, tx } from '../db';
import { bad, clientScope, iso, missing, type Viewer } from '../guard';
import { capJson, isObj, listPractices, logWrite, requireAdminPerm, requireClient, str, strList, type Meta } from './setup-common';

const PERM = 'intake_forms';
const Q_TYPES = ['text', 'textarea', 'date', 'number', 'radio', 'checkbox', 'scale', 'body_selector'];
const LANG_RE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;

export interface UiQuestion {
  id: string; type: string; required: boolean; label: string; helpText: string; placeholder: string; options: string[];
  minValue: number; maxValue: number; minLabel: string; maxLabel: string; bodyParts: string[];
}
export interface UiPage { id: string; title: string; description: string; questions: UiQuestion[] }
export interface UiForm { formName: string; active: boolean; defaultLanguage: string; languages: string[]; pages: UiPage[] }

export interface LiveIntakeRow {
  id: string; name: string; email: string; status: 'Custom form' | 'Default form'; languages: string[]; questions: number;
  submissions: number; completion: number; sms: boolean; updated: string | null;
}
export interface LiveIntakeList { rows: LiveIntakeRow[]; weeks: string[]; weekly: Record<string, number[]> }
export interface LiveIntakeForm { clientId: string; practice: string; saved: UiForm | null; sms: boolean; updatedAt: string | null; updatedBy: string | null }

const BODY: Record<string, string> = {
  head: 'Head', neck: 'Neck', upper_back: 'Upper back', lower_back: 'Lower back', left_shoulder: 'Left shoulder', right_shoulder: 'Right shoulder',
  left_arm: 'Left arm', right_arm: 'Right arm', left_hand: 'Left hand', right_hand: 'Right hand', hips: 'Hips', left_knee: 'Left knee', right_knee: 'Right knee',
  left_foot: 'Left foot', right_foot: 'Right foot',
};
const toBodyKey = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const ALL_BODY = Object.values(BODY);

const tt = (x: any, lang: string): string => {
  if (typeof x === 'string') return x;
  if (!isObj(x)) return '';
  return String(x[lang] ?? x.en ?? Object.values(x)[0] ?? '');
};

/** Stored row -> builder FormState. */
export function rowToForm(r: Record<string, any>): UiForm {
  const lang = r.default_language || 'en';
  const pages: any[] = Array.isArray(r.pages) ? [...r.pages].sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0)) : [];
  return {
    formName: r.form_name || 'New patient intake',
    active: r.extra?.active !== false,
    defaultLanguage: lang,
    languages: Array.isArray(r.supported_languages) && r.supported_languages.length ? r.supported_languages : [lang],
    pages: pages.map(p => ({
      id: String(p.id), title: tt(p.title, lang), description: tt(p.description, lang),
      questions: (Array.isArray(p.questions) ? [...p.questions].sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0)) : []).map((qq: any) => ({
        id: String(qq.id), type: Q_TYPES.includes(qq.type) ? qq.type : 'text', required: !!qq.required,
        label: tt(qq.label, lang), helpText: tt(qq.description, lang), placeholder: tt(qq.placeholder, lang),
        options: (Array.isArray(qq.options) ? qq.options : []).map((o: any) => tt(o?.label, lang) || String(o?.value ?? '')),
        minValue: Number.isFinite(qq.minValue) ? qq.minValue : 1, maxValue: Number.isFinite(qq.maxValue) ? qq.maxValue : 10,
        minLabel: tt(qq.minLabel, lang) || 'No pain', maxLabel: tt(qq.maxLabel, lang) || 'Worst pain',
        bodyParts: Array.isArray(qq.bodyParts) && qq.bodyParts.length ? qq.bodyParts.map((b: string) => BODY[b] ?? b) : ALL_BODY,
      })),
    })),
  };
}

/** Builder FormState -> stored columns. `prev` is the stored row, used to keep translations and fieldKeys. */
function formToRow(f: any, prev: Record<string, any> | null) {
  if (!isObj(f)) throw bad('Invalid form.');
  capJson(f, 300_000, 'The form');
  const formName = str(f.formName, 120, 'Form name', { required: true });
  const lang = str(f.defaultLanguage, 10, 'Default language') || 'en';
  if (!LANG_RE.test(lang)) throw bad('Unknown default language.');
  const languages = strList(f.languages, 40, 10, 'Languages');
  if (languages.some(l => !LANG_RE.test(l))) throw bad('Unknown language.');
  if (!languages.includes(lang)) languages.unshift(lang);
  if (!Array.isArray(f.pages)) throw bad('Pages are missing.');
  if (f.pages.length > 30) throw bad('Too many pages (max 30).');

  const prevPages: any[] = Array.isArray(prev?.pages) ? prev!.pages : [];
  const prevLang = prev?.default_language || 'en';
  // Keep other languages only when the default-language text did not change.
  const keep = (old: any, text: string) => {
    if (isObj(old) && tt(old, prevLang) === text && prevLang === lang) return { ...old, [lang]: text };
    return { [lang]: text };
  };
  const ids = new Set<string>();
  const uniq = (id: unknown, field: string) => {
    const s = str(id, 60, field, { required: true });
    if (!/^[A-Za-z0-9_-]+$/.test(s) || ids.has(s)) throw bad(`${field} is not valid.`);
    ids.add(s);
    return s;
  };
  let total = 0;
  const pages = f.pages.map((p: any, pi: number) => {
    if (!isObj(p)) throw bad('Invalid page.');
    const old = prevPages.find(x => x?.id === p.id);
    if (!Array.isArray(p.questions) || p.questions.length > 60) throw bad('A page has too many questions (max 60).');
    total += p.questions.length;
    const title = str(p.title, 200, 'Page title');
    const description = str(p.description, 1000, 'Page description');
    return {
      id: uniq(p.id, 'Page id'), order: pi, title: keep(old?.title, title),
      ...(description ? { description: keep(old?.description, description) } : {}),
      ...(old?.icon ? { icon: old.icon } : {}),
      questions: p.questions.map((qq: any, qi: number) => {
        if (!isObj(qq)) throw bad('Invalid question.');
        if (!Q_TYPES.includes(qq.type)) throw bad('Unknown question type.');
        const o = (Array.isArray(old?.questions) ? old.questions : []).find((x: any) => x?.id === qq.id);
        const label = str(qq.label, 500, 'Question');
        const help = str(qq.helpText, 1000, 'Help text');
        const placeholder = str(qq.placeholder, 200, 'Placeholder');
        const out: Record<string, any> = { id: uniq(qq.id, 'Question id'), type: qq.type, order: qi, required: qq.required === true, label: keep(o?.label, label) };
        if (help) out.description = keep(o?.description, help);
        if (placeholder) out.placeholder = keep(o?.placeholder, placeholder);
        if (o?.fieldKey) out.fieldKey = o.fieldKey;
        if (qq.type === 'radio' || qq.type === 'checkbox') {
          const opts = strList(qq.options, 50, 200, 'Options');
          if (!opts.length) throw bad(`"${label || 'A question'}" needs at least one option.`);
          const oldOpts: any[] = Array.isArray(o?.options) ? o.options : [];
          out.options = opts.map((text, i) => {
            const prevOpt = oldOpts.find(x => tt(x?.label, prevLang) === text);
            return { id: prevOpt?.id || `o${i + 1}`, value: prevOpt?.value || toBodyKey(text) || `option_${i + 1}`, label: keep(prevOpt?.label, text) };
          });
        }
        if (qq.type === 'scale') {
          const min = Number(qq.minValue), max = Number(qq.maxValue);
          if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max > 100 || min >= max) throw bad('Scale range is not valid.');
          out.minValue = min; out.maxValue = max;
          out.minLabel = keep(o?.minLabel, str(qq.minLabel, 60, 'Scale label'));
          out.maxLabel = keep(o?.maxLabel, str(qq.maxLabel, 60, 'Scale label'));
        }
        if (qq.type === 'body_selector') out.bodyParts = strList(qq.bodyParts, 40, 40, 'Body parts').map(toBodyKey);
        return out;
      }),
    };
  });
  if (total > 400) throw bad('Too many questions (max 400).');
  return { form_name: formName, default_language: lang, supported_languages: languages, pages, active: f.active !== false };
}

/* ---------------- read ---------------- */

export async function loadIntakeList(v: Viewer): Promise<LiveIntakeList> {
  const practices = await listPractices(v);
  const ids = practices.map(p => p.id);
  const [rows, stats, weeksRows] = await Promise.all([
    q(`SELECT c.id, c.email, c.intake_sms_enabled, f.id AS form_id, f.supported_languages, f.pages, f.updated_at
       FROM clients c LEFT JOIN intake_form_configs f ON f.id = c.id WHERE c.id = ANY($1)`, [ids]),
    q(`SELECT client_id, count(*) FILTER (WHERE status = 'completed' AND completed_at > now() - interval '30 days')::int AS done,
              count(*) FILTER (WHERE created_at > now() - interval '30 days')::int AS started
       FROM intake_tokens WHERE client_id = ANY($1) GROUP BY client_id`, [ids]),
    q(`SELECT client_id, floor(extract(epoch FROM (date_trunc('week', now()) - date_trunc('week', completed_at))) / 604800)::int AS ago, count(*)::int AS n
       FROM intake_tokens WHERE client_id = ANY($1) AND status = 'completed' AND completed_at > date_trunc('week', now()) - interval '9 weeks'
       GROUP BY 1, 2`, [ids]),
  ]);
  const weeks = Array.from({ length: 10 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - d.getDay() + 1 - (9 - i) * 7);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  });
  const weekly: Record<string, number[]> = {};
  for (const w of weeksRows) {
    const arr = (weekly[w.client_id] ??= Array(10).fill(0));
    if (w.ago >= 0 && w.ago <= 9) arr[9 - w.ago] = w.n;
  }
  return {
    weeks, weekly,
    rows: practices.map(p => {
      const r = rows.find(x => x.id === p.id) ?? {};
      const s = stats.find(x => x.client_id === p.id);
      const pages: any[] = Array.isArray(r.pages) ? r.pages : [];
      return {
        id: p.id, name: p.name, email: r.email || '', status: r.form_id ? 'Custom form' : 'Default form',
        languages: r.form_id && Array.isArray(r.supported_languages) ? r.supported_languages : ['en', 'es'],
        questions: pages.reduce((a, pg) => a + (Array.isArray(pg?.questions) ? pg.questions.length : 0), 0),
        submissions: s?.done ?? 0, completion: s?.started ? Math.min(1, s.done / s.started) : 0,
        sms: r.intake_sms_enabled !== false, updated: iso(r.updated_at),
      } as LiveIntakeRow;
    }),
  };
}

/** Builder data for one practice, or null when the viewer may not reach it / it does not exist. */
export async function loadIntakeForm(v: Viewer, clientId: string | null): Promise<LiveIntakeForm | null> {
  if (!clientId) return null;
  const scope = clientScope(v);
  if (scope !== null && !scope.includes(clientId)) return null;
  const c = await one('SELECT id, coalesce(name, practice_name, id) AS name, intake_sms_enabled FROM clients WHERE id = $1', [clientId]);
  if (!c) return null;
  const f = await one('SELECT * FROM intake_form_configs WHERE id = $1', [clientId]);
  return { clientId, practice: c.name, saved: f ? rowToForm(f) : null, sms: c.intake_sms_enabled !== false, updatedAt: iso(f?.updated_at), updatedBy: f?.updated_by ?? null };
}

/* ---------------- write ---------------- */

/** PUT { form } saves the builder, or { copyFrom: clientId } copies another practice's pages. */
export async function saveIntakeForm(v: Viewer, clientId: string, b: any, meta: Meta) {
  await requireAdminPerm(v, PERM);
  const p = await requireClient(v, clientId);
  let copied: string | null = null;
  const saved = await tx(async c => {
    const prev = (await c.query('SELECT * FROM intake_form_configs WHERE id = $1 FOR UPDATE', [p.id])).rows[0] ?? null;
    let row: ReturnType<typeof formToRow>;
    if (b?.copyFrom !== undefined) {
      const src = await requireClient(v, b.copyFrom);
      if (src.id === p.id) throw bad('Choose another practice to copy from.');
      const s = (await c.query('SELECT * FROM intake_form_configs WHERE id = $1', [src.id])).rows[0];
      if (!s) throw bad(`${src.name} uses the default form; there is nothing to copy.`);
      copied = src.name;
      row = { form_name: s.form_name, default_language: s.default_language, supported_languages: s.supported_languages, pages: s.pages, active: prev?.extra?.active !== false };
    } else {
      row = formToRow(b?.form, prev);
    }
    if (prev) {
      await c.query(`UPDATE intake_form_configs SET form_name=$2, default_language=$3, supported_languages=$4, pages=$5, is_default=false, updated_at=now(), updated_by=$6,
                       extra = extra || $7 WHERE id=$1`,
        [p.id, row.form_name, row.default_language, row.supported_languages, JSON.stringify(row.pages), v.email, JSON.stringify({ active: row.active })]);
    } else {
      await c.query(`INSERT INTO intake_form_configs (id, client_id, form_name, supported_languages, default_language, pages, is_default, created_at, updated_at, created_by, updated_by, extra)
                     VALUES ($1,$1,$2,$3,$4,$5,false,now(),now(),$6,$6,$7)`,
        [p.id, row.form_name, row.supported_languages, row.default_language, JSON.stringify(row.pages), v.email, JSON.stringify({ active: row.active })]);
    }
    return { row, created: !prev };
  });
  const questions = (saved.row.pages as any[]).reduce((a, pg) => a + (pg.questions?.length ?? 0), 0);
  await logWrite(v, p.id, saved.created ? 'intake_form_created' : 'intake_form_updated',
    copied ? `Copied the intake form from ${copied} to ${p.name}` : `${saved.created ? 'Created' : 'Updated'} the intake form for ${p.name}`,
    { formName: saved.row.form_name, pages: saved.row.pages.length, questions, languages: saved.row.supported_languages, ...(copied ? { copiedFrom: b.copyFrom } : {}) }, meta);
  return { pages: saved.row.pages.length, questions };
}

/** PATCH { sms } (optionally with clientIds[] for bulk, admin only) turns the intake text message on or off. */
export async function setIntakeSms(v: Viewer, clientId: string, b: any, meta: Meta) {
  await requireAdminPerm(v, PERM);
  if (typeof b?.sms !== 'boolean') throw bad('Say whether intake SMS is on.');
  const ids: string[] = Array.isArray(b.clientIds) && b.clientIds.length ? strList(b.clientIds, 200, 100, 'Practices') : [clientId];
  const practices = [];
  for (const id of ids) practices.push(await requireClient(v, id));
  if (!practices.length) throw missing('Practice');
  await q('UPDATE clients SET intake_sms_enabled = $2, updated_at = now() WHERE id = ANY($1)', [practices.map(x => x.id), b.sms]);
  for (const x of practices) {
    await logWrite(v, x.id, b.sms ? 'intake_sms_enabled' : 'intake_sms_disabled', `Intake SMS ${b.sms ? 'enabled' : 'disabled'} for ${x.name}`, { intakeSmsEnabled: b.sms }, meta);
  }
  return { updated: practices.length };
}
