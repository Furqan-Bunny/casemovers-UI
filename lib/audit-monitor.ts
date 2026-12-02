/**
 * Audit Log Monitoring (Finding #12 — Observability)
 * HIPAA 164.308(a)(1)(ii)(D) — Information System Activity Review
 *
 * Reviews the existing audit-log collections on a schedule and flags
 * suspicious activity (brute-force logins, bulk PHI access, export spikes).
 *
 * READ-ONLY over the log collections: this module only queries logs and
 * writes its own run records. It never mutates application data, so it is
 * fully additive and cannot break existing flows.
 *
 * The cron handler in app/api/cron/audit-monitor/route.ts calls
 * runAuditMonitor() and emails findings to the security team.
 */

import { adminDb } from './firebase-admin';

// ---- Thresholds (env-overridable, safe defaults) ----------------------------

function num(envVar: string | undefined, fallback: number): number {
  const n = envVar ? parseInt(envVar, 10) : NaN;
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

const THRESHOLDS = {
  // Same IP hitting failed logins repeatedly = likely brute force / credential stuffing
  failedLoginPerIp: num(process.env.ALERT_FAILED_LOGIN_PER_IP, 10),
  // Same email failing repeatedly = targeted account attack
  failedLoginPerEmail: num(process.env.ALERT_FAILED_LOGIN_PER_EMAIL, 5),
  // Overall failed-login volume in the window
  failedLoginTotal: num(process.env.ALERT_FAILED_LOGIN_TOTAL, 30),
  // A single user pulling many bulk downloads = possible exfiltration
  bulkDownloadPerUser: num(process.env.ALERT_BULK_DOWNLOAD_PER_USER, 3),
  // A single user touching an unusually high number of patient records
  phiAccessPerUser: num(process.env.ALERT_PHI_ACCESS_PER_USER, 150),
  // PHI export volume in the window
  phiExportTotal: num(process.env.ALERT_PHI_EXPORT_TOTAL, 5),
};

export type AlertSeverity = 'critical' | 'warning';

export interface AuditFinding {
  severity: AlertSeverity;
  type: string;
  title: string;
  detail: string;
  count: number;
}

export interface AuditMonitorResult {
  since: Date;
  until: Date;
  windowMinutes: number;
  counts: {
    failedLogins: number;
    phiAccessEvents: number;
    phiExports: number;
  };
  findings: AuditFinding[];
}

const STATE_DOC = adminDb.collection('auditMonitorState').doc('singleton');

/**
 * Determine the review window. Uses the previous run's timestamp so no events
 * are skipped or double-counted; falls back to a fixed lookback on first run.
 */
async function resolveWindow(defaultLookbackMinutes: number): Promise<{ since: Date; until: Date }> {
  const until = new Date();
  let since = new Date(until.getTime() - defaultLookbackMinutes * 60 * 1000);
  try {
    const snap = await STATE_DOC.get();
    const last = snap.exists ? snap.data()?.lastRunAt : null;
    const lastDate = last?.toDate?.() ?? (last ? new Date(last) : null);
    // Only trust the stored value if it's within a sane range (< 24h ago),
    // otherwise a long outage would create a huge, noisy window.
    if (lastDate && until.getTime() - lastDate.getTime() < 24 * 60 * 60 * 1000) {
      since = lastDate;
    }
  } catch {
    // fall back to the default lookback window
  }
  return { since, until };
}

async function collect(collection: string, since: Date, until: Date): Promise<any[]> {
  try {
    const snap = await adminDb
      .collection(collection)
      .where('timestamp', '>=', since)
      .where('timestamp', '<', until)
      .get();
    return snap.docs.map((d) => d.data());
  } catch (err) {
    console.error(`[audit-monitor] Failed to read ${collection}:`, err);
    return [];
  }
}

function tally(items: any[], key: (item: any) => string | undefined): Map<string, number> {
  const map = new Map<string, number>();
  for (const item of items) {
    const k = key(item);
    if (!k) continue;
    map.set(k, (map.get(k) || 0) + 1);
  }
  return map;
}

/**
 * Run one monitoring pass. Reads the audit-log collections for the review
 * window, evaluates the threshold rules, and returns any findings.
 * Also persists a run record for the audit trail.
 */
export async function runAuditMonitor(defaultLookbackMinutes = 60): Promise<AuditMonitorResult> {
  const { since, until } = await resolveWindow(defaultLookbackMinutes);
  const windowMinutes = Math.round((until.getTime() - since.getTime()) / 60000);

  const [failedLogins, phiAccess, phiExports] = await Promise.all([
    collect('failedLoginLogs', since, until),
    collect('phiAccessLogs', since, until),
    collect('auditLogs', since, until),
  ]);

  const findings: AuditFinding[] = [];

  // --- Rule 1: brute force from a single IP ---
  for (const [ip, count] of tally(failedLogins, (i) => i.ipAddress)) {
    if (ip !== 'unknown' && count >= THRESHOLDS.failedLoginPerIp) {
      findings.push({
        severity: 'critical',
        type: 'brute_force_ip',
        title: 'Repeated failed logins from one IP',
        detail: `IP ${ip} produced ${count} failed login attempts (threshold ${THRESHOLDS.failedLoginPerIp}).`,
        count,
      });
    }
  }

  // --- Rule 2: targeted attack on a single account ---
  for (const [email, count] of tally(failedLogins, (i) => i.email)) {
    if (email !== 'unknown' && count >= THRESHOLDS.failedLoginPerEmail) {
      findings.push({
        severity: 'warning',
        type: 'account_targeted',
        title: 'Repeated failed logins for one account',
        detail: `Account ${email} had ${count} failed login attempts (threshold ${THRESHOLDS.failedLoginPerEmail}).`,
        count,
      });
    }
  }

  // --- Rule 3: overall failed-login spike ---
  if (failedLogins.length >= THRESHOLDS.failedLoginTotal) {
    findings.push({
      severity: 'warning',
      type: 'failed_login_spike',
      title: 'High overall failed-login volume',
      detail: `${failedLogins.length} failed login attempts in the last ${windowMinutes} min (threshold ${THRESHOLDS.failedLoginTotal}).`,
      count: failedLogins.length,
    });
  }

  // --- Rule 4: bulk-download exfiltration by a single user ---
  const bulkByUser = tally(
    phiAccess.filter((e) => e.action === 'bulk_download'),
    (i) => i.email || i.userId,
  );
  for (const [user, count] of bulkByUser) {
    if (count >= THRESHOLDS.bulkDownloadPerUser) {
      findings.push({
        severity: 'critical',
        type: 'bulk_download',
        title: 'Multiple bulk downloads by one user',
        detail: `User ${user} performed ${count} bulk downloads (threshold ${THRESHOLDS.bulkDownloadPerUser}).`,
        count,
      });
    }
  }

  // --- Rule 5: unusually high PHI access by a single user ---
  for (const [user, count] of tally(phiAccess, (i) => i.email || i.userId)) {
    if (user && count >= THRESHOLDS.phiAccessPerUser) {
      findings.push({
        severity: 'warning',
        type: 'phi_access_volume',
        title: 'Unusually high PHI access by one user',
        detail: `User ${user} accessed PHI ${count} times in ${windowMinutes} min (threshold ${THRESHOLDS.phiAccessPerUser}).`,
        count,
      });
    }
  }

  // --- Rule 6: PHI export spike ---
  const exports = phiExports.filter((e) => e.action === 'PHI_EXPORT');
  if (exports.length >= THRESHOLDS.phiExportTotal) {
    findings.push({
      severity: 'warning',
      type: 'phi_export_spike',
      title: 'High PHI export volume',
      detail: `${exports.length} PHI exports in the last ${windowMinutes} min (threshold ${THRESHOLDS.phiExportTotal}).`,
      count: exports.length,
    });
  }

  const result: AuditMonitorResult = {
    since,
    until,
    windowMinutes,
    counts: {
      failedLogins: failedLogins.length,
      phiAccessEvents: phiAccess.length,
      phiExports: exports.length,
    },
    findings,
  };

  // Persist run record + advance the window pointer (audit trail / proof of review)
  try {
    await adminDb.collection('auditMonitorRuns').add({
      ...result,
      findingsCount: findings.length,
      ranAt: until,
    });
    await STATE_DOC.set({ lastRunAt: until, lastFindingsCount: findings.length }, { merge: true });
  } catch (err) {
    console.error('[audit-monitor] Failed to persist run record:', err);
  }

  return result;
}

/**
 * Build the HTML + text alert email for a set of findings.
 * Returns null when there are no findings (nothing to send).
 */
export function buildAlertEmail(to: string, result: AuditMonitorResult): {
  to: string;
  subject: string;
  html: string;
  text: string;
} | null {
  if (result.findings.length === 0) return null;

  const criticals = result.findings.filter((f) => f.severity === 'critical').length;
  const windowStr = `${result.since.toISOString()} → ${result.until.toISOString()}`;

  const rows = result.findings
    .map(
      (f) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #eee;">
          <span style="display:inline-block;padding:2px 8px;border-radius:4px;font-size:12px;font-weight:600;color:#fff;background:${
            f.severity === 'critical' ? '#dc2626' : '#d97706'
          };">${f.severity.toUpperCase()}</span>
        </td>
        <td style="padding:8px;border-bottom:1px solid #eee;font-size:14px;color:#333;"><strong>${f.title}</strong><br><span style="color:#666;">${f.detail}</span></td>
      </tr>`,
    )
    .join('');

  const html = `<!DOCTYPE html>
<html><body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;background:#f5f5f5;">
  <div style="max-width:640px;margin:32px auto;background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 2px 4px rgba(0,0,0,0.1);">
    <div style="background:${criticals > 0 ? '#dc2626' : '#d97706'};padding:28px 30px;">
      <h1 style="margin:0;color:#fff;font-size:22px;">🔐 CaseMover Security Alert</h1>
      <p style="margin:8px 0 0;color:rgba(255,255,255,0.9);font-size:14px;">${result.findings.length} finding(s), ${criticals} critical</p>
    </div>
    <div style="padding:28px 30px;">
      <p style="margin:0 0 6px;color:#666;font-size:13px;">Review window: <strong>${windowStr}</strong></p>
      <p style="margin:0 0 20px;color:#666;font-size:13px;">Volume: ${result.counts.failedLogins} failed logins · ${result.counts.phiAccessEvents} PHI access events · ${result.counts.phiExports} exports</p>
      <table style="width:100%;border-collapse:collapse;">${rows}</table>
      <p style="margin:24px 0 0;color:#999;font-size:12px;">Review the full logs in the admin portal under Logs. Adjust thresholds via the ALERT_* environment variables.</p>
    </div>
    <div style="background:#f8f9fa;padding:16px 30px;text-align:center;border-top:1px solid #e5e5e5;">
      <p style="margin:0;color:#999;font-size:12px;">Automated audit-log monitor · CaseMover</p>
    </div>
  </div>
</body></html>`;

  const text = [
    `CaseMover Security Alert — ${result.findings.length} finding(s), ${criticals} critical`,
    `Review window: ${windowStr}`,
    `Volume: ${result.counts.failedLogins} failed logins, ${result.counts.phiAccessEvents} PHI access events, ${result.counts.phiExports} exports`,
    '',
    ...result.findings.map((f) => `[${f.severity.toUpperCase()}] ${f.title} — ${f.detail}`),
    '',
    'Review the full logs in the admin portal under Logs.',
  ].join('\n');

  return {
    to,
    subject: `${criticals > 0 ? '🚨 CRITICAL' : '⚠️'} CaseMover Security Alert — ${result.findings.length} finding(s)`,
    html,
    text,
  };
}

/**
 * Resolve the list of security-alert recipient emails.
 * Prefers the SECURITY_ALERT_EMAILS env var (comma-separated);
 * falls back to all super_admin accounts in the admins collection.
 */
export async function resolveAlertRecipients(): Promise<string[]> {
  const fromEnv = (process.env.SECURITY_ALERT_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (fromEnv.length > 0) return fromEnv;

  try {
    const snap = await adminDb.collection('admins').where('role', '==', 'super_admin').get();
    const emails = snap.docs
      .map((d) => (d.data().email || d.data().adminEmail || '').toLowerCase())
      .filter(Boolean);
    return Array.from(new Set(emails));
  } catch (err) {
    console.error('[audit-monitor] Failed to resolve alert recipients:', err);
    return [];
  }
}
