/**
 * Shared dashboard templates.
 *
 * A company can be LINKED to a template instead of holding its own copy of a dashboard:
 * its `customDashboardConfig` is then just `{ enabled: true, templateId }`, and the boards,
 * widgets, overview, timeline and updates all come from the template at request time. Editing
 * the template updates every linked company at once.
 *
 * Templates live in `dashboardTemplates/{templateId}` with the same `customDashboardConfig`
 * shape a company has, so the existing settings page edits them (`?type=template`). Firm-specific
 * scoping comes from the company's portal ID (relation / cascade filters), so a template never
 * names a firm.
 */
import { adminDb } from '@/lib/firebase-admin';
import { TEMPLATES_COLLECTION, LAW_FIRM_TEMPLATE_ID } from '@/lib/dashboard-template-ids';

export { TEMPLATES_COLLECTION, LAW_FIRM_TEMPLATE_ID, LAW_FIRM_TEMPLATE_NAME, LAW_FIRM_TEMPLATE_HREF } from '@/lib/dashboard-template-ids';

// Keys of a dashboard config that come from the template for a linked company.
const CONTENT_KEYS = ['boards', 'widgetsConfig', 'overviewConfig', 'timelineConfig', 'updatesConfig'] as const;

// Templates are read on every dashboard request of every linked user; cache them briefly so a
// page load (which fans out into many API calls) costs one Firestore read. Short enough that a
// template save shows up within seconds.
const CACHE_TTL_MS = 30_000;
const cache = new Map<string, { at: number; config: any | null }>();

export function clearDashboardTemplateCache(templateId?: string) {
  if (templateId) cache.delete(templateId);
  else cache.clear();
}

/** The template's own dashboard config, or null if it does not exist yet. */
export async function getDashboardTemplate(templateId: string): Promise<any | null> {
  const hit = cache.get(templateId);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.config;
  const doc = await adminDb.collection(TEMPLATES_COLLECTION).doc(templateId).get();
  const config = doc.exists ? (doc.data()?.customDashboardConfig || null) : null;
  cache.set(templateId, { at: Date.now(), config });
  return config;
}

export function isTemplateLinked(config: any): boolean {
  return !!config?.templateId;
}

// The practices (client IDs) a linked company belongs to, so a template that spans several
// practices only shows a company the boards of the practices it is actually on.
const companyClientsCache = new Map<string, { at: number; ids: Set<string> | null }>();

async function getCompanyClientIds(companyDocId: string): Promise<Set<string> | null> {
  const hit = companyClientsCache.get(companyDocId);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.ids;
  const doc = await adminDb.collection('externalCompanies').doc(companyDocId).get();
  let ids: Set<string> | null = null;
  if (doc.exists) {
    const d = doc.data() || {};
    ids = new Set<string>([
      ...(Array.isArray(d.clients) ? d.clients.map((c: any) => String(c.clientId)) : []),
      ...(d.clientId ? [String(d.clientId)] : []),
    ]);
  }
  companyClientsCache.set(companyDocId, { at: Date.now(), ids });
  return ids;
}

/**
 * Resolve a stored dashboard config into the one to use. A config linked to a template gets a
 * copy of the template's content (keeping its own link fields), narrowed to the company's
 * practices; anything else is returned unchanged. A link to a missing template resolves to null
 * so the user falls back to the role-based dashboard instead of an empty one.
 */
export async function resolveDashboardTemplate<T = any>(config: T): Promise<T | null> {
  const cfg: any = config;
  if (!cfg?.templateId) return config;
  const template = await getDashboardTemplate(String(cfg.templateId));
  if (!template?.enabled) return null;
  // Callers mutate the config they get back (e.g. backfilling board clientIds), so never hand
  // out the cached template itself.
  const content = JSON.parse(JSON.stringify(template));
  const resolved: any = { ...cfg, enabled: true };
  for (const key of CONTENT_KEYS) {
    if (content[key] !== undefined) resolved[key] = content[key];
  }
  if (!resolved.customName && content.customName) resolved.customName = content.customName;

  const clientIds = cfg.companyDocId ? await getCompanyClientIds(String(cfg.companyDocId)) : null;
  if (clientIds && clientIds.size > 0) {
    resolved.boards = (resolved.boards || []).filter((b: any) => !b.clientId || clientIds.has(String(b.clientId)));
    const slugs = new Set(resolved.boards.map((b: any) => b.boardSlug));
    if (Array.isArray(resolved.widgetsConfig?.widgets)) {
      resolved.widgetsConfig = {
        ...resolved.widgetsConfig,
        widgets: resolved.widgetsConfig.widgets.filter((w: any) => !w.boardSlug || slugs.has(w.boardSlug)),
      };
    }
  }
  return resolved;
}

/** The stored config for a company linked to a template. */
export function templateLinkConfig(companyDocId: string, templateId: string = LAW_FIRM_TEMPLATE_ID) {
  return { enabled: true, templateId, companyDocId, boards: [] as any[] };
}
