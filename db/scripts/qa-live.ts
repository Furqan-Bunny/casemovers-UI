// Live-mode QA crawl for the new UI: signs in as one seeded account per role, opens every page
// that role can reach, and checks each one renders database data (not the mock sample data).
//   QA_BASE=http://localhost:3012 node --experimental-strip-types db/scripts/qa-live.ts
// Needs DATABASE_URL (+ DATABASE_SSL) for the same database the dev server uses, to pick ids.
import fs from 'node:fs';
import path from 'node:path';
import { connect } from './db.ts';

const BASE = process.env.QA_BASE || 'http://localhost:3012';
const PASSWORD = 'CaseMovers-Demo-2026!';
const mockNames: string[] = fs.existsSync(process.env.QA_MOCK_NAMES || '') ? fs.readFileSync(process.env.QA_MOCK_NAMES!, 'utf8').split(/\r?\n/).filter(Boolean) : [];

const db = await connect();
const one = async (sql: string, p: unknown[] = []) => (await db.query<Record<string, any>>(sql, p)).rows[0];

// One active account per role, all from the same practice where possible (Northside).
const north = await one(`SELECT id, name, email FROM clients WHERE name = 'Northside Spine & Pain'`);
const accounts: Record<string, { email: string; expect: string[] }> = {
  admin: { email: 'morgan@casemovers.example', expect: ['Morgan Hale'] },
  medical: { email: north.email, expect: [north.name] },
};
const internalP = await one(`SELECT email, name FROM internal_users WHERE client_id = $1 AND status = 'active' AND role = 'provider' LIMIT 1`, [north.id]);
const internalN = await one(`SELECT email, name FROM internal_users WHERE client_id = $1 AND status = 'active' AND role = 'non-provider' LIMIT 1`, [north.id]);
const extP = await one(`SELECT email, name FROM external_users WHERE client_id = $1 AND status = 'active' AND role = 'provider' AND NOT coalesce(is_company_admin,false) LIMIT 1`, [north.id]);
const extN = await one(`SELECT email, name FROM external_users WHERE client_id = $1 AND status = 'active' AND role = 'non-provider' AND NOT coalesce(is_company_admin,false) LIMIT 1`, [north.id]);
const coAdmin = await one(`SELECT e.email, e.name FROM external_users e JOIN external_companies c ON c.company_id = e.company_id WHERE e.is_company_admin AND e.status = 'active' AND c.status = 'active' LIMIT 1`);
const atty = await one(`SELECT email, name FROM attorneys WHERE status = 'active' AND clients @> $1::jsonb LIMIT 1`, [JSON.stringify([{ clientId: north.id }])]);
for (const [role, row] of Object.entries({ internal: internalP, 'internal(non-provider)': internalN, provider: extP, 'non-provider': extN, 'company-admin': coAdmin, attorney: atty })) {
  if (row) accounts[role] = { email: row.email, expect: [row.name] };
}

// Ids for detail pages.
const ids = {
  client: north.id,
  company: (await one(`SELECT id FROM external_companies WHERE status = 'active' LIMIT 1`)).id,
  user: (await one(`SELECT id FROM internal_users WHERE client_id = $1 LIMIT 1`, [north.id])).id,
  dash: (await one(`SELECT d->>'id' AS id FROM clients, jsonb_array_elements(dashboard_configs) d WHERE clients.id = $1 LIMIT 1`, [north.id])).id,
  report: (await one(`SELECT id FROM custom_reports WHERE client_id = $1 LIMIT 1`, [north.id])).id,
  patient: (await one(`SELECT id FROM synced_board_items WHERE client_id = $1 AND board_id = '7100000001' LIMIT 1`, [north.id])).id,
};
await db.close();

const BOARDS = ['patients', 'appointments', 'billing', 'funding-batches', 'records-requests'];
const pages: Record<string, string[]> = {
  admin: ['', '/clients', `/clients/${ids.client}/settings`, '/monday', '/users', `/users/${ids.user}/settings`,
    '/custom-dashboards', '/custom-dashboards/new', `/custom-dashboards/${ids.dash}/edit?client=${ids.client}`, '/law-firm-template', '/law-firm-template/edit',
    '/custom-reports', '/custom-reports/new', `/custom-reports/${ids.report}/edit`, '/intake-forms', `/intake-forms/${ids.client}`, `/intake-forms/${ids.client}/preview`,
    '/submit-case', '/extension-configs', '/logs', '/manage-admins', `/entity/company/${ids.company}`, '/profile', '/settings'],
  medical: ['', ...BOARDS.map(b => `/boards/${b}`), `/patients/${ids.patient}`, '/users', '/external-companies', '/custom-dashboards', '/custom-reports', '/intake-forms', '/logs', '/profile', '/settings'],
  internal: ['', ...BOARDS.map(b => `/boards/${b}`), `/patients/${ids.patient}`, '/profile', '/settings'],
  provider: ['', ...BOARDS.map(b => `/boards/${b}`), `/patients/${ids.patient}`, '/profile', '/settings', '/submit-case'],
  'non-provider': ['', ...BOARDS.map(b => `/boards/${b}`), `/patients/${ids.patient}`, '/profile', '/settings', '/submit-case'],
  'company-admin': ['', ...BOARDS.map(b => `/boards/${b}`), '/users', '/profile', '/settings', '/submit-case'],
  attorney: ['', ...BOARDS.map(b => `/boards/${b}`), `/patients/${ids.patient}`, '/profile', '/settings', '/submit-case'],
};

async function signIn(email: string): Promise<{ cookie: string; role: string } | null> {
  const r = await fetch(`${BASE}/api/preview-data/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ email, password: PASSWORD }) });
  if (!r.ok) return null;
  const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
  return { cookie, role: (await r.json()).role };
}

type Result = { role: string; page: string; status: number; verdict: 'ok' | 'warn' | 'fail'; note: string };
const results: Result[] = [];
for (const [label, acc] of Object.entries(accounts)) {
  const s = await signIn(acc.email);
  if (!s) { results.push({ role: label, page: '(sign-in)', status: 0, verdict: 'fail', note: `cannot sign in as ${acc.email}` }); continue; }
  const list = [...(pages[s.role] ?? [])];
  const seen = new Set(list);
  for (let li = 0; li < list.length; li++) {
    const p = list[li];
    const url = `${BASE}/ui-preview/${s.role}${p}`;
    const t0 = Date.now();
    const r = await fetch(url, { headers: { Cookie: s.cookie }, redirect: 'manual' });
    const html = await r.text();
    const ms = Date.now() - t0;
    const redirect = /NEXT_REDIRECT;replace;([^;"]+)/.exec(html)?.[1];
    // Streaming responses keep status 200, so look for the not-found page itself.
    const notFound = r.status === 404 || /NEXT_NOT_FOUND|Page Not Found|This page could not be found/.test(html);
    const serverError = r.status >= 500 || /Application error|Unhandled Runtime Error|Internal Server Error/i.test(html);
    // Follow every in-app link of this role found on the page (sidebar, buttons), once.
    for (const m of html.matchAll(new RegExp(`href="/ui-preview/${s.role}([^"#]*)"`, 'g'))) {
      const link = m[1].replace(/&amp;/g, '&');
      if (!seen.has(link) && seen.size < 200) { seen.add(link); list.push(link); }
    }
    const mockHits = mockNames.filter(n => html.includes(n));
    const expectHit = acc.expect.some(e => html.includes(e.replace(/&/g, '&amp;')) || html.includes(e));
    let verdict: Result['verdict'] = 'ok'; const notes: string[] = [];
    if (serverError) { verdict = 'fail'; notes.push(`server error ${r.status}`); }
    else if (redirect) { verdict = 'fail'; notes.push(`redirect → ${redirect}`); }
    else if (notFound) { verdict = 'warn'; notes.push('404'); }
    if (mockHits.length) { verdict = verdict === 'ok' ? 'warn' : verdict; notes.push(`mock names: ${mockHits.slice(0, 3).join(', ')}${mockHits.length > 3 ? ` +${mockHits.length - 3}` : ''}`); }
    if (!expectHit && verdict === 'ok') notes.push('viewer name not in HTML');
    if (ms > 8000) notes.push(`slow ${ms}ms`);
    results.push({ role: label, page: p || '/', status: r.status, verdict, note: notes.join('; ') });
  }
}

const pad = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s.padEnd(n));
for (const r of results) console.log(`${r.verdict === 'ok' ? ' ok ' : r.verdict.toUpperCase()}  ${pad(r.role, 22)} ${pad(r.page, 52)} ${r.status}  ${r.note}`);
const bad = results.filter(r => r.verdict !== 'ok');
console.log(`\n${results.length} pages, ${results.length - bad.length} ok, ${bad.filter(r => r.verdict === 'warn').length} warn, ${bad.filter(r => r.verdict === 'fail').length} fail`);
fs.writeFileSync(path.resolve(process.cwd(), 'db/.local/qa-live.json'), JSON.stringify(results, null, 2));
