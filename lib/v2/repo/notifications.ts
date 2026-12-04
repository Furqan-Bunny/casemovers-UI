// Header bell: rows of the notifications table addressed to the viewer.
// A practice's notifications are keyed by its clients.primary_user_id (as the portal writes them); everyone else by
// their own user_id (admins: their id/email). Only the owner can read or mark them.
import { one, q } from '../db';
import { audit, iso, missing, type Viewer } from '../guard';

type Meta = { ip: string; ua: string };

export interface LiveNotification { id: string; title: string; message: string; link: string | null; type: string | null; read: boolean; at: string | null }

async function recipient(v: Viewer): Promise<string | null> {
  switch (v.kind) {
    case 'practice': return (await one<{ u: string }>('SELECT primary_user_id AS u FROM clients WHERE id = $1', [v.id]))?.u ?? null;
    case 'internal': return (await one<{ u: string }>('SELECT user_id AS u FROM internal_users WHERE id = $1', [v.id]))?.u ?? null;
    case 'external': return (await one<{ u: string }>('SELECT user_id AS u FROM external_users WHERE id = $1', [v.id]))?.u ?? null;
    case 'attorney': return (await one<{ u: string }>('SELECT user_id AS u FROM attorneys WHERE id = $1', [v.id]))?.u ?? null;
    case 'admin': return v.id;
  }
}

export async function listNotifications(v: Viewer): Promise<{ items: LiveNotification[]; unread: number }> {
  const uid = await recipient(v);
  if (!uid) return { items: [], unread: 0 };
  const [rows, count] = await Promise.all([
    q(`SELECT id, title, message, link, type, read, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC NULLS LAST LIMIT 20`, [uid]),
    one<{ n: number }>(`SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND NOT read`, [uid]),
  ]);
  return {
    items: rows.map(r => ({ id: r.id, title: r.title || 'Notification', message: r.message || '', link: r.link || null, type: r.type || null, read: !!r.read, at: iso(r.created_at) })),
    unread: count?.n ?? 0,
  };
}

export async function markRead(v: Viewer, id: string, meta: Meta) {
  const uid = await recipient(v);
  const r = uid ? await q(`UPDATE notifications SET read = true WHERE id = $1 AND user_id = $2 RETURNING id`, [id, uid]) : [];
  if (!r.length) throw missing('Notification');
  await audit(v, v.kind === 'admin' ? 'NOTIFICATION_READ' : 'notification_read', 'Marked a notification as read', { notificationId: id }, meta);
  return { ok: true };
}

export async function markAllRead(v: Viewer, meta: Meta) {
  const uid = await recipient(v);
  const r = uid ? await q(`UPDATE notifications SET read = true WHERE user_id = $1 AND NOT read RETURNING id`, [uid]) : [];
  if (r.length) await audit(v, v.kind === 'admin' ? 'NOTIFICATIONS_READ' : 'notifications_read', `Marked ${r.length} notification(s) as read`, { count: r.length }, meta);
  return { updated: r.length };
}
