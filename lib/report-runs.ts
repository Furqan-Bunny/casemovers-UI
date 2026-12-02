import { adminDb } from '@/lib/firebase-admin';
import crypto from 'crypto';

// A single execution of a custom report — either an automated scheduled email
// or a manual "Run/Download" by an admin. Stored under each report so the
// history is per-report and queryable without a composite index.
export type ReportRunStatus = 'sent' | 'partial' | 'failed' | 'downloaded';

export interface ReportRunRecord {
  reportId: string;
  reportName: string;
  clientId: string;
  trigger: 'scheduled' | 'manual';
  status: ReportRunStatus;
  recipientCount?: number;
  recipients?: string[];
  failedRecipients?: string[];
  rowCount?: number;
  error?: string;
  runBy?: string; // admin email for manual runs
}

/**
 * Append a run record to customReports/{reportId}/runs.
 * Never throws — logging history must not break the report flow.
 */
export async function logReportRun(rec: ReportRunRecord): Promise<void> {
  try {
    if (!rec.reportId) return;

    // Idempotent id: a single manual download that gets sent twice (double-click, client
    // retry, or a platform retry after a slow response) executes the run handler more than
    // once. A random id would record each as a separate history row. Instead, derive the id
    // from the run's content + a short time bucket so identical runs within the same window
    // collapse to ONE document (the duplicate write just overwrites, not appends).
    const bucket = Math.floor(Date.now() / 10000); // 10-second window
    const dedupeKey = [rec.reportId, rec.trigger, rec.status, rec.rowCount ?? 0, rec.runBy || 'system', bucket].join('|');
    const id = `run_${crypto.createHash('sha1').update(dedupeKey).digest('hex').slice(0, 24)}`;
    const doc: Record<string, any> = {
      reportId: rec.reportId,
      reportName: rec.reportName || '',
      clientId: rec.clientId || '',
      trigger: rec.trigger,
      status: rec.status,
      recipientCount: rec.recipientCount ?? 0,
      recipients: rec.recipients ?? [],
      rowCount: rec.rowCount ?? 0,
      createdAt: new Date(),
    };
    if (rec.failedRecipients && rec.failedRecipients.length > 0) doc.failedRecipients = rec.failedRecipients;
    if (rec.error) doc.error = rec.error;
    if (rec.runBy) doc.runBy = rec.runBy;

    await adminDb
      .collection('customReports').doc(rec.reportId)
      .collection('runs').doc(id)
      .set(doc);
  } catch (e) {
    console.error('[report-runs] Failed to log run for report', rec.reportId, e);
  }
}
