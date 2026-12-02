/**
 * PHI Access Audit Logging (H-3)
 * HIPAA 164.312(b) — Audit Controls
 *
 * Logs WHO accessed WHAT patient/board data, WHEN, and from WHERE.
 * Fire-and-forget: does not block the response.
 */

import { adminDb } from './firebase-admin';
import { NextRequest } from 'next/server';

interface AuditEntry {
  userId?: string;
  email?: string;
  role?: string;
  clientId?: string;
  action: 'view_patient' | 'view_events' | 'view_updates' | 'view_board' | 'view_file' | 'update_item' | 'submit_case' | 'bulk_download' | 'upload_file' | 'delete_file' | 'export_data';
  resourceId: string; // patientId or boardId
  resource?: string;
  resourceType?: 'patient' | 'board';
  description?: string; // human-readable description for the activity log
}

export function logPhiAccess(request: NextRequest, entry: AuditEntry): void {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')
    || 'unknown';

  // Fire-and-forget — never block the response
  adminDb.collection('phiAccessLogs').add({
    ...entry,
    ipAddress: ip,
    userAgent: request.headers.get('user-agent') || 'unknown',
    timestamp: new Date(),
  }).catch((err) => {
    console.error('[audit] Failed to write PHI access log:', err);
  });
}
