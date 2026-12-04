// Platform settings (system_settings, migration 0006). Admin only.
// admin_security_policy: the rules for administrator accounts shown on System settings.
import { isIP } from 'node:net';
import { one } from '../db';
import { audit, bad, forbidden, iso, type Viewer } from '../guard';

type Meta = { ip: string; ua: string };

export interface SecurityPolicy {
  requireMfaForAdmins: boolean;
  idleMinutes: number;            // sign out after inactivity (HIPAA guidance: 15 or less)
  sessionHours: number;           // longest session
  lockAfterFailedAttempts: number;
  lockMinutes: number;            // how long an email stays locked after too many failures
  passwordMaxAgeDays: number;
  ipAllowlist: string[];          // admin sign-in only from these IPs / CIDR ranges (empty = anywhere)
}
export interface SecurityPolicyData { policy: SecurityPolicy; updatedAt: string | null; updatedBy: string | null; updatedByName: string | null }

const KEY = 'admin_security_policy';
export const POLICY_DEFAULTS: SecurityPolicy = {
  requireMfaForAdmins: true, idleMinutes: 15, sessionHours: 24, lockAfterFailedAttempts: 5, lockMinutes: 15, passwordMaxAgeDays: 90, ipAllowlist: [],
};
/** [min, max] for each number. */
export const POLICY_RANGES = {
  idleMinutes: [5, 15], sessionHours: [1, 24], lockAfterFailedAttempts: [3, 10], lockMinutes: [5, 1440], passwordMaxAgeDays: [30, 365],
} as const;

const requireAdmin = (v: Viewer) => { if (v.kind !== 'admin') throw forbidden(); };

export async function getSecurityPolicy(v: Viewer): Promise<SecurityPolicyData> {
  requireAdmin(v);
  const r = await one<{ value: Partial<SecurityPolicy>; updated_at: string; updated_by: string | null; name: string | null }>(
    `SELECT s.value, s.updated_at, s.updated_by, (SELECT a.display_name FROM admins a WHERE lower(a.email) = lower(s.updated_by) LIMIT 1) AS name
       FROM system_settings s WHERE s.key = $1`, [KEY]);
  return {
    policy: { ...POLICY_DEFAULTS, ...(r?.value ?? {}) },
    updatedAt: iso(r?.updated_at), updatedBy: r?.updated_by ?? null, updatedByName: r?.name ?? null,
  };
}

function int(b: any, k: keyof typeof POLICY_RANGES, label: string): number {
  const n = Number(b?.[k]);
  const [min, max] = POLICY_RANGES[k];
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`${label} must be a whole number from ${min} to ${max}.`);
  return n;
}

function cidr(s: string): boolean {
  const [ip, bits, extra] = s.split('/');
  if (extra !== undefined) return false;
  const fam = isIP(ip);
  if (!fam) return false;
  if (bits === undefined) return true;
  const n = Number(bits);
  return /^\d{1,3}$/.test(bits) && n >= (fam === 4 ? 8 : 16) && n <= (fam === 4 ? 32 : 128);
}

export async function saveSecurityPolicy(v: Viewer, b: any, meta: Meta): Promise<SecurityPolicyData> {
  requireAdmin(v);
  if (typeof b?.requireMfaForAdmins !== 'boolean') throw bad('Say whether admins must use two-step verification.');
  if (!Array.isArray(b?.ipAllowlist)) throw bad('The IP allowlist must be a list.');
  if (b.ipAllowlist.length > 50) throw bad('At most 50 IP addresses or ranges.');
  const ips = Array.from(new Set((b.ipAllowlist as unknown[]).map(x => (typeof x === 'string' ? x.trim() : ''))).values()).filter(Boolean);
  const badIp = ips.find(x => x.length > 64 || !cidr(x));
  if (badIp) throw bad(`"${badIp.slice(0, 64)}" is not an IP address or CIDR range (for example 203.0.113.0/24).`);
  const policy: SecurityPolicy = {
    requireMfaForAdmins: b.requireMfaForAdmins,
    idleMinutes: int(b, 'idleMinutes', 'Sign out after inactivity'),
    sessionHours: int(b, 'sessionHours', 'Longest session'),
    lockAfterFailedAttempts: int(b, 'lockAfterFailedAttempts', 'Failed sign-ins before lock'),
    lockMinutes: int(b, 'lockMinutes', 'Lock duration'),
    passwordMaxAgeDays: int(b, 'passwordMaxAgeDays', 'Password age'),
    ipAllowlist: ips,
  };
  const before = (await getSecurityPolicy(v)).policy;
  const changed = (Object.keys(policy) as (keyof SecurityPolicy)[]).filter(k => JSON.stringify(policy[k]) !== JSON.stringify(before[k]));
  if (!changed.length) throw bad('Nothing changed.');
  await one(`INSERT INTO system_settings (key, value, updated_at, updated_by) VALUES ($1, $2, now(), $3)
             ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by`, [KEY, JSON.stringify(policy), v.email]);
  await audit(v, 'UPDATE_SECURITY_POLICY', `Changed the admin security policy (${changed.join(', ')})`,
    { changes: Object.fromEntries(changed.map(k => [k, { from: before[k], to: policy[k] }])) }, meta);
  return { policy, updatedAt: new Date().toISOString(), updatedBy: v.email, updatedByName: v.name };
}
