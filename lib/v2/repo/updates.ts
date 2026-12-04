// Item updates (Monday-style comments with one level of replies) for the new UI's live mode: table item_updates.
// Bodies are sanitized HTML. The sanitizer below is a server-side port of sanitizeRichText/finalizeRichText in
// components/ui/rich-text.tsx (that module is a client component, so it cannot be imported here). Keep the two in step.
import crypto from 'node:crypto';
import { q } from '../db';
import { bad, forbidden, iso, missing, type Viewer } from '../guard';
import { actorFor, boardIdOf, logAudit, pairKeys, phiLog, practiceConfigs, rowVisible, type Actor, type Meta, type PracticeCfg } from './boards';

// ---------------------------------------------------------------------------------------------
// Sanitizer (same allowlist as components/ui/rich-text.tsx)
// ---------------------------------------------------------------------------------------------

const ALLOWED = new Set(['p', 'div', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'ul', 'ol', 'li', 'a', 'blockquote', 'span', 'code']);
const RENAME: Record<string, string> = { div: 'p', strong: 'b', em: 'i', strike: 's' };
const escapeAttr = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (raw: string, name: string) => {
  const m = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(raw);
  if (!m) return null;
  return (m[2] ?? m[3] ?? m[4] ?? '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
};
const safeHref = (href: string) => {
  const h = href.trim();
  return /^(https?:|mailto:)/i.test(h) ? h : null;
};

export function sanitizeHtml(html: string): string {
  if (!html) return '';
  const src = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|iframe|object|embed|template|svg|math)\b[\s\S]*?<\/\1\s*>/gi, '');
  let out = '';
  const open: { tag: string; out: string }[] = [];
  const re = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>|<[^>]*>?/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    out += src.slice(last, m.index).replace(/>/g, '&gt;');
    last = m.index + m[0].length;
    const tagName = m[1]?.toLowerCase();
    if (!tagName || !ALLOWED.has(tagName)) continue;
    const tag = RENAME[tagName] ?? tagName;
    const closing = m[0].startsWith('</');
    if (tag === 'br') { if (!closing) out += '<br>'; continue; }
    if (closing) {
      let at = open.length - 1;
      while (at >= 0 && open[at].tag !== tag) at--;
      if (at === -1) continue;
      while (open.length > at) out += `</${open.pop()!.out}>`;
      continue;
    }
    if (tag === 'a') {
      const href = safeHref(attr(m[2], 'href') ?? '');
      if (!href) { open.push({ tag: 'a', out: 'span' }); out += '<span>'; continue; }
      open.push({ tag: 'a', out: 'a' });
      out += `<a href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer nofollow">`;
      continue;
    }
    if (tag === 'span') {
      const mention = attr(m[2], 'data-mention');
      open.push({ tag: 'span', out: 'span' });
      out += mention ? `<span class="mention" data-mention="${escapeAttr(mention)}" contenteditable="false">` : '<span>';
      continue;
    }
    open.push({ tag, out: tag });
    out += `<${tag}>`;
  }
  out += src.slice(last).replace(/>/g, '&gt;');
  while (open.length) out += `</${open.pop()!.out}>`;
  return out;
}

export function finalizeHtml(html: string): string {
  const EMPTY = '<p>(?:\\s|&nbsp;|<br>)*</p>';
  const edges = new RegExp(`^(?:${EMPTY})+|(?:${EMPTY})+$`, 'g');
  const beforeBlock = new RegExp(`(?:${EMPTY})+(?=<(?:ul|ol|blockquote)>)`, 'g');
  const afterBlock = new RegExp(`(</(?:ul|ol|blockquote)>)(?:${EMPTY})+`, 'g');
  let s = sanitizeHtml(html);
  let prev = '';
  while (prev !== s) {
    prev = s;
    s = s.replace(edges, '').replace(beforeBlock, '').replace(afterBlock, '$1').replace(/([^>])<br><\/p>/g, '$1</p>');
  }
  return s;
}

export const htmlToPlain = (html: string) =>
  html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|blockquote)>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n').trim();

/** Names mentioned in sanitized HTML (data-mention attributes), de-duplicated. */
export function mentionsIn(html: string): string[] {
  const out = new Set<string>();
  const re = /data-mention="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const name = m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
    if (name && name.length <= 120) out.add(name);
  }
  return Array.from(out).slice(0, 25);
}

// ---------------------------------------------------------------------------------------------
// Shapes the UI uses (PUpdate / TUpdate in _mock/patient.ts, plus ownership)
// ---------------------------------------------------------------------------------------------

export interface LiveReply { id: string; author: string; at: string; body: string; mine?: boolean }
export interface LiveUpdate { id: string; author: string; role: string; at: string; body: string; source: string; itemId: string; mine?: boolean; replies: LiveReply[] }
export interface MentionPerson { id: string; name: string; role: string }

export const isMine = (v: Viewer, u: Record<string, any>) => u.author_kind === v.kind && String(u.author_id || '') === v.id;

/** item_updates rows (any order, deleted rows already excluded) -> threads, newest first; replies oldest first. */
export function threads(v: Viewer, rows: Record<string, any>[]): LiveUpdate[] {
  const top = rows.filter(r => !r.parent_id);
  const byParent = new Map<string, Record<string, any>[]>();
  for (const r of rows) if (r.parent_id) (byParent.get(r.parent_id) || byParent.set(r.parent_id, []).get(r.parent_id)!).push(r);
  const at = (r: Record<string, any>) => iso(r.created_at) || '';
  return top
    .map(u => ({
      id: u.id, author: u.author_name || 'Unknown', role: u.author_role || '', at: at(u), body: sanitizeHtml(u.body || ''), source: u.source || '', itemId: u.item_id,
      mine: isMine(v, u) || undefined,
      replies: (byParent.get(u.id) || []).sort((x, y) => at(x).localeCompare(at(y)))
        .map(r => ({ id: r.id, author: r.author_name || 'Unknown', at: at(r), body: sanitizeHtml(r.body || ''), mine: isMine(v, r) || undefined })),
    }))
    .sort((x, y) => y.at.localeCompare(x.at));
}

// ---------------------------------------------------------------------------------------------
// Scope helpers
// ---------------------------------------------------------------------------------------------

/** Every (client|board) key the viewer has, with the practice config behind it. */
function allPairs(pcs: PracticeCfg[]) {
  const entries = pcs.flatMap(p => p.boards.map(b => ({ p, b, slug: String(b.boardSlug) })));
  return { keys: pairKeys(entries), entries };
}

/** The board entry an item was read through, when the item passes that board's row filter (else null = 404). */
function visibleEntry(a: Actor, entries: ReturnType<typeof allPairs>['entries'], item: Record<string, any>) {
  const e = entries.find(x => x.p.id === item.client_id && boardIdOf(x.b, x.slug) === item.board_id);
  return e && rowVisible(a, e.p, e.b, item) ? e : null;
}

const roleLabel = (a: Actor) => {
  const r = a.row;
  switch (a.v.kind) {
    case 'practice': return 'Practice admin';
    case 'attorney': return 'Attorney';
    case 'internal': return String(r.display_role || (r.role ? String(r.role).replace(/[-_]/g, ' ').replace(/^./, (c: string) => c.toUpperCase()) : 'Staff'));
    default: return String(r.display_role || r.custom_role_label || (a.userRole === 'company_admin' ? 'Company admin' : a.userRole === 'provider' ? 'Provider' : 'Staff'));
  }
};

const ID_RE = /^[A-Za-z0-9_:-]{1,200}$/;

// ---------------------------------------------------------------------------------------------
// Read (lazy refresh) / post / delete
// ---------------------------------------------------------------------------------------------

/** Updates on one item the viewer may see (GET /updates?itemId=). */
export async function listUpdates(v: Viewer, itemId: string, meta: Meta) {
  if (!ID_RE.test(itemId)) throw missing('Item');
  const a = await actorFor(v);
  const pcs = await practiceConfigs(a);
  const { keys, entries } = allPairs(pcs);
  const rows = await q<Record<string, any>>(
    `SELECT u.*, s.client_id AS s_client, s.board_id AS s_board, s.id AS s_id, s.item_name AS s_name, s.fields AS s_fields, s.custom_fields AS s_custom FROM synced_board_items s
       LEFT JOIN item_updates u ON u.item_id = s.id AND u.board_id = s.board_id AND u.client_id = s.client_id AND u.deleted_at IS NULL
      WHERE s.id = $1 AND s.client_id || '|' || s.board_id = ANY($2)`, [itemId, keys]);
  if (!rows.length) throw missing('Item');
  const r0 = rows[0];
  const e0 = visibleEntry(a, entries, { id: r0.s_id, client_id: r0.s_client, board_id: r0.s_board, item_name: r0.s_name, fields: r0.s_fields, custom_fields: r0.s_custom });
  if (!e0) throw missing('Item');
  const p = e0.p;
  if (!p?.updatesEnabled) throw forbidden('Updates are turned off for this practice.');
  await phiLog(a, 'view_updates', { clientId: p.id, resourceId: itemId, resource: 'item', resourceType: 'item', description: 'Viewed item updates' }, meta);
  return { updates: threads(v, rows.filter(r => r.id)) };
}

export async function postUpdate(v: Viewer, body: any, meta: Meta) {
  const itemId = String(body?.itemId ?? '');
  const parentId = body?.parentId == null || body.parentId === '' ? null : String(body.parentId);
  if (typeof body?.body !== 'string') throw bad('Please enter update text.');
  if (body.body.length > 50_000) throw bad('The update is too long.');
  if (!parentId && !ID_RE.test(itemId)) throw missing('Item');
  if (parentId && !ID_RE.test(parentId)) throw missing('Update');
  const html = finalizeHtml(body.body);
  const plain = htmlToPlain(html);
  if (!plain.replace(/ /g, ' ').trim()) throw bad(parentId ? 'Please enter reply text.' : 'Please enter update text.');
  if (html.length > 20_000 || plain.length > 10_000) throw bad('The update is too long (10,000 characters at most).');

  const a = await actorFor(v);
  const pcs = await practiceConfigs(a);
  const { keys, entries } = allPairs(pcs);
  // The item (or the parent update's item) must be on a board this viewer has at that practice.
  const item = parentId
    ? await q<Record<string, any>>(
        `SELECT s.id, s.client_id, s.board_id, s.item_name, s.fields, s.custom_fields, s.monday_updated_at FROM item_updates u
           JOIN synced_board_items s ON s.id = u.item_id AND s.board_id = u.board_id AND s.client_id = u.client_id
          WHERE u.id = $1 AND u.parent_id IS NULL AND u.deleted_at IS NULL AND s.client_id || '|' || s.board_id = ANY($2) LIMIT 1`, [parentId, keys]).then(r => r[0])
    : await q<Record<string, any>>(
        `SELECT id, client_id, board_id, item_name, fields, custom_fields, monday_updated_at FROM synced_board_items WHERE id = $1 AND client_id || '|' || board_id = ANY($2) LIMIT 1`, [itemId, keys]).then(r => r[0]);
  const e = item ? visibleEntry(a, entries, item) : null;
  if (!item || !e) throw missing(parentId ? 'Update' : 'Item');
  if (!e?.p.updatesEnabled) throw forbidden('Updates are turned off for this practice.');

  const id = crypto.randomBytes(15).toString('base64url').replace(/[-_]/g, 'x').slice(0, 20);
  const mentions = mentionsIn(html);
  const role = roleLabel(a);
  const rows = await q<Record<string, any>>(
    `INSERT INTO item_updates (id, board_id, item_id, client_id, parent_id, author_kind, author_id, author_name, author_email, author_role, body, mentions, source, created_at, extra)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,now(),$14) RETURNING *`,
    [id, item.board_id, item.id, item.client_id, parentId, v.kind, v.id, v.name || v.email, v.email, role, html, mentions, e.p.name,
      JSON.stringify({ source: 'new-ui', pendingMondayPush: true })]);
  await logAudit(v, parentId ? 'reply_update' : 'post_update', `${parentId ? 'Replied to an update' : 'Posted an update'} on a ${e.p.boards.find(b => String(b.boardId) === item.board_id)?.boardName || 'board'} item`,
    { itemId: item.id, boardId: item.board_id, clientId: item.client_id, updateId: id, parentId, mentions: mentions.length }, meta);
  const r = rows[0];
  const at = iso(r.created_at) || new Date().toISOString();
  return parentId
    ? { reply: { id, author: r.author_name, at, body: html, mine: true } as LiveReply, parentId }
    : { update: { id, author: r.author_name, role, at, body: html, source: e.p.name, itemId: item.id, mine: true, replies: [] } as LiveUpdate };
}

/** Soft-deletes an update or reply the viewer wrote (replies of a deleted update are hidden with it). */
export async function deleteUpdate(v: Viewer, id: string, meta: Meta) {
  if (!ID_RE.test(id)) throw missing('Update');
  const a = await actorFor(v);
  const pcs = await practiceConfigs(a);
  const { keys, entries } = allPairs(pcs);
  const own = (await q<Record<string, any>>(
    `SELECT s.id, s.client_id, s.board_id, s.item_name, s.fields, s.custom_fields, s.monday_updated_at FROM item_updates u
       JOIN synced_board_items s ON s.id = u.item_id AND s.board_id = u.board_id AND s.client_id = u.client_id
      WHERE u.id = $1 AND u.author_kind = $2 AND u.author_id = $3 AND u.deleted_at IS NULL AND u.client_id || '|' || u.board_id = ANY($4) LIMIT 1`,
    [id, v.kind, v.id, keys]))[0];
  if (!own || !visibleEntry(a, entries, own)) throw missing('Update');
  const rows = await q<{ id: string; item_id: string; client_id: string; board_id: string; parent_id: string | null }>(
    `UPDATE item_updates SET deleted_at = now(), extra = extra || $4
      WHERE id = $1 AND author_kind = $2 AND author_id = $3 AND deleted_at IS NULL AND client_id || '|' || board_id = ANY($5)
      RETURNING id, item_id, client_id, board_id, parent_id`,
    [id, v.kind, v.id, JSON.stringify({ deletedBy: v.email }), keys]);
  if (!rows.length) throw missing('Update');
  await logAudit(v, 'delete_update', rows[0].parent_id ? 'Deleted a reply' : 'Deleted an update', { updateId: id, itemId: rows[0].item_id, clientId: rows[0].client_id }, meta);
  return { ok: true };
}
