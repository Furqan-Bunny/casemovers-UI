// Sanity checks on the data: every reference points at a row that exists.
//   npm run db:check
import { connect } from './db.ts';

const CHECKS: [string, string][] = [
  ['internal_users.client_id -> clients', `SELECT count(*)::int n FROM internal_users u LEFT JOIN clients c ON c.id = u.client_id WHERE c.id IS NULL`],
  ['external_users.client_id -> clients', `SELECT count(*)::int n FROM external_users u LEFT JOIN clients c ON c.id = u.client_id WHERE c.id IS NULL`],
  ['external_users.company_id -> external_companies.company_id', `SELECT count(*)::int n FROM external_users u LEFT JOIN external_companies c ON c.company_id = u.company_id WHERE u.company_id IS NOT NULL AND c.id IS NULL`],
  ['attorneys.law_firm_id -> external_companies.company_id', `SELECT count(*)::int n FROM attorneys a LEFT JOIN external_companies c ON c.company_id = a.law_firm_id WHERE c.id IS NULL`],
  ['custom_report_runs.report_id -> custom_reports', `SELECT count(*)::int n FROM custom_report_runs r LEFT JOIN custom_reports c ON c.id = r.report_id WHERE c.id IS NULL`],
  ['extension_config_versions.config_id -> extension_configs', `SELECT count(*)::int n FROM extension_config_versions v LEFT JOIN extension_configs c ON c.id = v.config_id WHERE c.id IS NULL`],
  ['case_submission_logs.submission_id -> case_submissions', `SELECT count(*)::int n FROM case_submission_logs l LEFT JOIN case_submissions s ON s.id = l.submission_id WHERE s.id IS NULL`],
  ['internal_user_sessions.internal_user_id -> internal_users', `SELECT count(*)::int n FROM internal_user_sessions s LEFT JOIN internal_users u ON u.id = s.internal_user_id WHERE u.id IS NULL`],
  ['internal_user_logs.internal_user_id -> internal_users', `SELECT count(*)::int n FROM internal_user_logs l LEFT JOIN internal_users u ON u.id = l.internal_user_id WHERE u.id IS NULL`],
  ['intake_form_configs.client_id -> clients', `SELECT count(*)::int n FROM intake_form_configs f LEFT JOIN clients c ON c.id = f.client_id WHERE c.id IS NULL`],
];

const db = await connect();
console.log(`Database: ${db.label}`);
let bad = 0;
try {
  for (const [label, sql] of CHECKS) {
    const { rows } = await db.query<{ n: number }>(sql);
    if (rows[0].n) bad++;
    console.log(`${rows[0].n ? 'FAIL' : ' ok '}  ${label}${rows[0].n ? ` (${rows[0].n} orphan rows)` : ''}`);
  }
  const { rows } = await db.query<{ name: string; users: number }>(`SELECT c.name, count(u.id)::int users FROM clients c LEFT JOIN internal_users u ON u.client_id = c.id GROUP BY c.name ORDER BY c.name`);
  console.log('\nStaff per practice:', rows.map(r => `${r.name}: ${r.users}`).join(', '));
} finally {
  await db.close();
}
process.exit(bad ? 1 : 0);
