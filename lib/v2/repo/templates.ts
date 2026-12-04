// Law firm template: dashboard_templates row 'lawFirm' (custom_dashboard_config jsonb).
// Companies "use" it when external_companies.custom_dashboard_config->>'templateId' = 'lawFirm'.
// Change history lives in dashboard_templates.extra.history (UI-only, newest first, capped).
import { one, q, tx } from '../db';
import { bad, iso, missing, type Viewer } from '../guard';
import { configToForm, formToConfig } from './dashboard-shape';
import { boardsByIds, boardsForClient } from './columns';
import { editorNames, logWrite, requireAdminPerm, str, type LiveBoard, type Meta } from './setup-common';

export const TEMPLATE_ID = 'lawFirm';
const PERM = 'custom_dashboards';
const MAX_HISTORY = 25;

export interface TemplateCompany { id: string; name: string; mode: string; users: number; practices: string; since: string }
export interface LiveTemplate {
  clientId: string | null; boards: LiveBoard[]; data: any; companies: TemplateCompany[];
  history: { at: string; by: string; change: string }[]; updatedAt: string | null;
}

/**
 * Boards for the template, from boards + board_columns: its practice's selected boards, plus any
 * board the template itself uses that the practice no longer selects (so nothing saved disappears).
 */
async function templateBoards(clientId: string | null, cfg: any): Promise<LiveBoard[]> {
  const own: string[] = (Array.isArray(cfg?.boards) ? cfg.boards : []).map((b: any) => String(b?.boardId ?? '')).filter(Boolean);
  const fromClient = clientId ? await boardsForClient(clientId) : [];
  const missingIds = own.filter(id => !fromClient.some(b => b.id === id));
  return missingIds.length ? [...fromClient, ...(await boardsByIds(missingIds))] : fromClient;
}

async function templateRow() {
  return one('SELECT * FROM dashboard_templates WHERE id = $1', [TEMPLATE_ID]);
}

export async function loadTemplate(): Promise<LiveTemplate> {
  const [t, cos] = await Promise.all([templateRow(), q(
    `SELECT c.id, c.company_name, c.company_type, c.clients, c.custom_dashboard_config AS cfg, c.activated_at, c.created_at, c.extra,
            (SELECT count(*)::int FROM external_users u WHERE u.company_id = c.company_id) AS users
     FROM external_companies c
     WHERE c.custom_dashboard_config->>'templateId' = $1 OR c.company_type = 'law_firm'
     ORDER BY c.company_name`, [TEMPLATE_ID])]);
  const cfg = t?.custom_dashboard_config ?? { enabled: true, boards: [] };
  const data = configToForm({ userRole: 'attorney', ...cfg, name: cfg.customName || t?.name || 'Law Firm Template' });
  let history: LiveTemplate['history'] = Array.isArray(t?.extra?.history) ? t!.extra.history : [];
  if (!history.length && t?.updated_at) history = [{ at: iso(t.updated_at)!, by: t.updated_by || 'system', change: 'Last saved' }];
  const [boards, names] = await Promise.all([templateBoards(t?.client_id ?? null, cfg), editorNames(history.map(h => h.by))]);
  const companies = cos.map(c => {
    const linked = c.cfg?.templateId === TEMPLATE_ID;
    const own = !linked && Array.isArray(c.cfg?.boards) && c.cfg.boards.length > 0;
    return {
      id: c.id, name: c.company_name || c.id,
      mode: linked ? 'Linked to template' : own ? 'Own copy (detached)' : 'No dashboard yet',
      users: c.users ?? 0,
      practices: (Array.isArray(c.clients) ? c.clients : []).map((x: any) => x?.clientName).filter(Boolean).join(', '),
      since: iso(c.extra?.templateLinkedAt || c.cfg?.detachedAt || c.activated_at || c.created_at) ?? new Date(0).toISOString(),
    };
  });

  history = history.map(h => ({ ...h, by: names[String(h.by).toLowerCase()] || h.by }));
  return { clientId: t?.client_id ?? null, boards, data, companies, history, updatedAt: iso(t?.updated_at) };
}

export async function saveTemplate(v: Viewer, id: string, b: any, meta: Meta) {
  if (id !== TEMPLATE_ID) throw missing('Template');
  const change = str(b?.change, 200, 'Change note') || 'Edited the template';
  const [, cur] = await Promise.all([requireAdminPerm(v, PERM), templateRow()]);
  // Boards the form may use: the practice's boards plus the boards the template uses.
  const formBoards = await templateBoards(cur?.client_id ?? null, cur?.custom_dashboard_config);
  const saved = await tx(async c => {
    const r = await c.query('SELECT * FROM dashboard_templates WHERE id = $1 FOR UPDATE', [TEMPLATE_ID]);
    const t = r.rows[0] ?? null;
    const prev = t?.custom_dashboard_config ?? {};
    const { name, ...rest } = formToConfig(b?.form, formBoards, { template: true });
    const next = { ...prev, enabled: true, ...rest, customName: name };
    delete (next as any).templateId;
    const history = [{ at: new Date().toISOString(), by: v.email, change }, ...(Array.isArray(t?.extra?.history) ? t.extra.history : [])].slice(0, MAX_HISTORY);
    if (t) {
      await c.query(`UPDATE dashboard_templates SET custom_dashboard_config = $2, updated_at = now(), updated_by = $3, extra = extra || $4 WHERE id = $1`,
        [TEMPLATE_ID, JSON.stringify(next), v.email, JSON.stringify({ history })]);
    } else {
      await c.query(`INSERT INTO dashboard_templates (id, name, custom_dashboard_config, created_at, updated_at, updated_by, extra) VALUES ($1,'Law Firm Template',$2,now(),now(),$3,$4)`,
        [TEMPLATE_ID, JSON.stringify(next), v.email, JSON.stringify({ history })]);
    }
    return next;
  });
  const linked = await one<{ n: number }>(`SELECT count(*)::int AS n FROM external_companies WHERE custom_dashboard_config->>'templateId' = $1`, [TEMPLATE_ID]);
  await logWrite(v, null, 'UPDATE_LAW_FIRM_TEMPLATE', `Updated the law firm template (${change})`,
    { templateId: TEMPLATE_ID, boards: saved.boards.length, widgets: saved.widgetsConfig?.widgets?.length ?? 0, linkedCompanies: linked?.n ?? 0 }, meta);
  return { linkedCompanies: linked?.n ?? 0 };
}

/** Link a company to the template, or detach it with its own copy of the template as it is now. */
export async function setCompanyTemplate(v: Viewer, id: string, companyId: string, b: any, meta: Meta) {
  if (id !== TEMPLATE_ID) throw missing('Template');
  await requireAdminPerm(v, PERM);
  const mode = b?.mode;
  if (mode !== 'link' && mode !== 'detach') throw bad('Choose link or detach.');
  const co = await one('SELECT id, company_id, company_name, custom_dashboard_config FROM external_companies WHERE id = $1', [companyId]);
  if (!co) throw missing('Company');
  const now = new Date().toISOString();
  let cfg: Record<string, any>;
  if (mode === 'link') {
    cfg = { enabled: true, templateId: TEMPLATE_ID, companyDocId: co.id, boards: [] };
  } else {
    const t = await templateRow();
    if (!t?.custom_dashboard_config) throw bad('The template has no dashboard to copy yet.');
    const { templateId: _t, ...copy } = t.custom_dashboard_config;
    cfg = { ...copy, enabled: true, companyDocId: co.id, detachedFromTemplate: TEMPLATE_ID, detachedAt: now };
  }
  await q(`UPDATE external_companies SET custom_dashboard_config = $2, updated_at = now(), extra = extra || $3 WHERE id = $1`,
    [co.id, JSON.stringify(cfg), JSON.stringify(mode === 'link' ? { templateLinkedAt: now } : { templateDetachedAt: now })]);
  await logWrite(v, null, mode === 'link' ? 'LINK_COMPANY_TO_TEMPLATE' : 'DETACH_COMPANY_FROM_TEMPLATE',
    `${mode === 'link' ? 'Linked' : 'Detached'} ${co.company_name} ${mode === 'link' ? 'to' : 'from'} the law firm template`,
    { templateId: TEMPLATE_ID, companyDocId: co.id, companyId: co.company_id }, meta);
  return { mode };
}
