// Contact and company directory for the invite dialogs (live mode), replacing the Monday sample boards.
// Contacts = attorneys + external users (+ internal users when inviting internal staff); companies = external_companies.
// Scope: admins search everything; a practice searches people and companies linked to its own practice
// (including people of companies linked to it). Server-side search, at most 20 rows per call.
import { q } from '../db';
import { bad, forbidden, type Viewer } from '../guard';

export interface DirectoryContact {
  id: string; kind: 'attorney' | 'external' | 'internal'; name: string; email: string; phone: string;
  firm: string | null; firmId: string | null; status: string; practiceIds: string[];
  /** Already has access to the practice chosen in the dialog. */
  inPractice: boolean;
}
export interface DirectoryCompany {
  id: string; name: string; domain: string; type: string; status: string; practiceIds: string[];
  /** Already linked to every practice chosen in the dialog. */
  linked: boolean;
}

const LIMIT = 20;
const like = (s: string) => `%${s.replace(/[\\%_]/g, m => `\\${m}`)}%`;
const LINKED = (a: string, p: string) => `(${a}.client_id = ${p} OR (jsonb_typeof(${a}.clients) = 'array' AND ${a}.clients @> jsonb_build_array(jsonb_build_object('clientId', ${p}::text))))`;
const ids = (row: { client_id: string | null; clients: any }) => {
  const out = new Set<string>();
  if (row.client_id) out.add(row.client_id);
  if (Array.isArray(row.clients)) row.clients.forEach((c: any) => c?.clientId && out.add(String(c.clientId)));
  return Array.from(out);
};

function scopeOf(v: Viewer): string | null {
  if (v.kind === 'admin') return null;
  if (v.kind === 'practice' && v.clientId) return v.clientId;
  throw forbidden();
}
function text(v: unknown, max = 100): string {
  if (v === null || v === undefined) return '';
  if (typeof v !== 'string') throw bad('Invalid search.');
  return v.trim().slice(0, max);
}

/** GET /directory/contacts?q=&practice=&for=external|attorney|internal */
export async function searchContacts(v: Viewer, p: URLSearchParams): Promise<{ contacts: DirectoryContact[] }> {
  const scope = scopeOf(v);
  const term = text(p.get('q'));
  const practice = text(p.get('practice'), 128) || scope || '';
  if (scope && practice !== scope) throw forbidden();
  const forKind = p.get('for');
  const withInternal = forKind === 'internal';
  // $1 search (or ''), $2 practice scope (or null = everything)
  const params = [term ? like(term) : '', scope];
  const match = (a: string) => `($1 = '' OR ${a}.name ILIKE $1 OR ${a}.email ILIKE $1)`;
  const linkedCos = `(SELECT co.company_id FROM external_companies co WHERE ${LINKED('co', '$2')})`;
  const sql = `
    SELECT 'attorney' AS kind, a.id, a.name, a.email, coalesce(a.phone, a.mfa_phone) AS phone, coalesce(a.law_firm_name, f.company_name) AS firm, f.id AS firm_id,
           a.status, a.client_id, a.clients
      FROM attorneys a LEFT JOIN external_companies f ON f.company_id = a.law_firm_id
     WHERE ${match('a')} AND ($2::text IS NULL OR ${LINKED('a', '$2')} OR a.law_firm_id IN ${linkedCos})
    UNION ALL
    SELECT 'external', u.id, u.name, u.email, coalesce(u.phone, u.mfa_phone), coalesce(u.company_name, f.company_name), f.id,
           u.status, u.client_id, u.clients
      FROM external_users u LEFT JOIN external_companies f ON f.company_id = u.company_id
     WHERE ${match('u')} AND ($2::text IS NULL OR ${LINKED('u', '$2')} OR u.company_id IN ${linkedCos})
    ${withInternal ? `UNION ALL
    SELECT 'internal', i.id, i.name, i.email, coalesce(i.phone, i.mfa_phone), i.client_name, NULL, i.status, i.client_id, NULL::jsonb
      FROM internal_users i WHERE ${match('i')} AND ($2::text IS NULL OR i.client_id = $2)` : ''}
    ORDER BY 3 NULLS LAST, 4 LIMIT ${LIMIT}`;
  const rows = await q(sql, params);
  return {
    contacts: rows.map(r => {
      const practiceIds = ids(r as any);
      return {
        id: r.id, kind: r.kind, name: r.name || r.email, email: r.email, phone: r.phone || '', firm: r.firm || null, firmId: r.firm_id || null,
        status: r.status || 'pending', practiceIds: scope ? practiceIds.filter(x => x === scope) : practiceIds,
        inPractice: !!practice && practiceIds.includes(practice),
      };
    }),
  };
}

/** GET /directory/companies?q=&practices=a,b */
export async function searchCompanies(v: Viewer, p: URLSearchParams): Promise<{ companies: DirectoryCompany[] }> {
  const scope = scopeOf(v);
  const term = text(p.get('q'));
  const wanted = text(p.get('practices'), 2000).split(',').map(s => s.trim()).filter(Boolean).slice(0, 20);
  if (scope && wanted.some(x => x !== scope)) throw forbidden();
  const practices = scope ? [scope] : wanted;
  // Companies linked to the chosen practices (admin with none chosen: every company).
  const rows = await q(
    `SELECT c.id, c.company_name, c.company_domain, c.company_type, c.status, c.client_id, c.clients
       FROM external_companies c
      WHERE ($1 = '' OR c.company_name ILIKE $1 OR c.company_domain ILIKE $1)
        AND (cardinality($2::text[]) = 0 OR c.client_id = ANY($2::text[])
             OR (jsonb_typeof(c.clients) = 'array' AND EXISTS (SELECT 1 FROM jsonb_array_elements(c.clients) e WHERE e->>'clientId' = ANY($2::text[]))))
      ORDER BY c.company_name LIMIT ${LIMIT}`, [term ? like(term) : '', practices]);
  const TYPE: Record<string, string> = { law_firm: 'Law firm', insurance: 'Insurance', medical_group: 'Medical group' };
  return {
    companies: rows.map(r => {
      const pids = ids(r as any);
      return {
        id: r.id, name: r.company_name || r.company_domain || r.id, domain: r.company_domain || '', type: TYPE[r.company_type] ?? 'Other',
        status: r.status || 'pending', practiceIds: scope ? pids.filter(x => x === scope) : pids,
        linked: practices.length > 0 && practices.every(x => pids.includes(x)),
      };
    }),
  };
}
