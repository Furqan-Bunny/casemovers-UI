// Item files for the new UI's live mode. Metadata in item_files, bytes in the private S3 bucket (lib/v2/s3.ts).
// A file column's value in synced_board_items.custom_fields is a list of { name, fileId } pointing at item_files.id.
//
// Every call re-checks scope on the server: the item must be on a board the viewer has at that practice, the column
// must be visible to them (download) or listed as a file column they may manage (upload/delete).
// The browser only ever gets short-lived presigned URLs, never a bucket URL or an S3 key.
import crypto from 'node:crypto';
import { q, tx } from '../db';
import { bad, forbidden, missing, type Viewer } from '../guard';
import { BUCKET, MAX_UPLOAD_BYTES, cleanFileName, deleteObject, headObject, presignDownload, presignUpload } from '../s3';
import { actorFor, boardIdOf, colsOf, rowVisible, colTitle, fileCols, logAudit, pairKeys, phiLog, practiceConfigs, visibleCols, type Meta, type PracticeCfg } from './boards';

const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', tif: 'image/tiff', tiff: 'image/tiff',
  txt: 'text/plain', csv: 'text/csv', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', zip: 'application/zip', dcm: 'application/dicom',
};
const ALLOWED_MIME = new Set(Object.values(MIME_BY_EXT));
const ID_RE = /^[A-Za-z0-9_:-]{1,200}$/;
const FILE_ID_RE = /^[A-Za-z0-9]{20}$/;

function mimeFor(fileName: string, given: unknown): string {
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  const byExt = MIME_BY_EXT[ext];
  const g = typeof given === 'string' ? given.toLowerCase().split(';')[0].trim() : '';
  if (!byExt) throw bad('This file type is not allowed. Use PDF, images, Word, Excel, CSV, text or ZIP files.');
  // Browsers sometimes send no type (or a generic one); the extension decides then. Otherwise both must agree.
  if (!g || g === 'application/octet-stream') return byExt;
  if (!ALLOWED_MIME.has(g)) throw bad('This file type is not allowed.');
  if (g !== byExt && !(byExt === 'application/zip' && g === 'application/x-zip-compressed')) throw bad('The file type does not match its extension.');
  return byExt;
}

const keyFor = (clientId: string, itemId: string, fileId: string, name: string) => `clients/${clientId}/items/${itemId}/${fileId}/${cleanFileName(name)}`;

function entryFor(pcs: PracticeCfg[], clientId: string, boardId: string) {
  for (const p of pcs) if (p.id === clientId) for (const b of p.boards) {
    const slug = String(b.boardSlug);
    if (boardIdOf(b, slug) === boardId) return { p, b, slug };
  }
  return null;
}

/** The item, checked against the viewer's boards, plus the file column rules for it. */
async function scopedItemForFiles(v: Viewer, itemId: string) {
  if (!ID_RE.test(itemId)) throw missing('Item');
  const a = await actorFor(v);
  const pcs = await practiceConfigs(a);
  const keys = pairKeys(pcs.flatMap(p => p.boards.map(b => ({ p, b, slug: String(b.boardSlug) }))));
  const item = (await q<Record<string, any>>(
    `SELECT id, client_id, board_id, item_name, board_name, fields, custom_fields, monday_updated_at FROM synced_board_items WHERE id = $1 AND client_id || '|' || board_id = ANY($2) LIMIT 1`, [itemId, keys]))[0];
  const e = item && entryFor(pcs, item.client_id, item.board_id);
  if (!item || !e || !rowVisible(a, e.p, e.b, item)) throw missing('Item');
  return { a, pcs, keys, item, ...e };
}

/** Presigned PUT for a new file in a file column the viewer may manage. */
export async function requestUpload(v: Viewer, body: any) {
  const itemId = String(body?.itemId ?? '');
  const columnId = String(body?.columnId ?? '');
  const fileName = String(body?.fileName ?? '').trim();
  const size = Number(body?.size);
  if (!fileName || fileName.length > 255) throw bad('The file needs a name (255 characters at most).');
  if (!Number.isInteger(size) || size <= 0) throw bad('The file is empty.');
  if (size > MAX_UPLOAD_BYTES) throw bad('The file is larger than 25 MB.');
  const mime = mimeFor(fileName, body?.mimeType);
  const { item, p, b, slug } = await scopedItemForFiles(v, itemId);
  if (!fileCols(b, colsOf(p, b, slug)).includes(columnId)) throw forbidden('You cannot add files to this column.');
  const fileId = crypto.randomBytes(20).toString('base64').replace(/[^A-Za-z0-9]/g, '').padEnd(20, 'x').slice(0, 20);
  const url = await presignUpload(keyFor(item.client_id, item.id, fileId, fileName), mime, size);
  return { fileId, url, headers: { 'Content-Type': mime }, maxBytes: MAX_UPLOAD_BYTES };
}

/** After the browser's PUT: re-check the object in S3, then record it on the item. */
export async function confirmUpload(v: Viewer, body: any, meta: Meta) {
  const itemId = String(body?.itemId ?? '');
  const columnId = String(body?.columnId ?? '');
  const fileId = String(body?.fileId ?? '');
  const fileName = String(body?.fileName ?? '').trim();
  if (!FILE_ID_RE.test(fileId)) throw bad('Unknown upload.');
  if (!fileName || fileName.length > 255) throw bad('Unknown upload.');
  const mime = mimeFor(fileName, body?.mimeType);
  const { a, item, p, b, slug } = await scopedItemForFiles(v, itemId);
  const cols = colsOf(p, b, slug);
  if (!fileCols(b, cols).includes(columnId)) throw forbidden('You cannot add files to this column.');
  const key = keyFor(item.client_id, item.id, fileId, fileName);
  const [head, dupe] = await Promise.all([headObject(key), q('SELECT 1 FROM item_files WHERE id = $1', [fileId])]);
  if (dupe.length) throw bad('This upload was already saved.');
  if (!head) throw bad('The upload did not reach storage. Please try again.');
  if (head.size <= 0 || head.size > MAX_UPLOAD_BYTES || (head.type && head.type.split(';')[0] !== mime)) {
    await deleteObject(key).catch(() => {});
    throw bad('The uploaded file does not match what was requested.');
  }
  const name = cleanFileName(fileName);
  await tx(async c => {
    await c.query(
      `INSERT INTO item_files (id, board_id, item_id, client_id, column_id, file_name, mime_type, size_bytes, s3_bucket, s3_key, uploaded_by, uploaded_at, extra)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now(),$12)`,
      [fileId, item.board_id, item.id, item.client_id, columnId, name, mime, head.size, BUCKET(), key, v.email, JSON.stringify({ source: 'new-ui', uploaderKind: v.kind, uploaderId: v.id })]);
    await c.query(
      `UPDATE synced_board_items
          SET custom_fields = jsonb_set(coalesce(custom_fields, '{}'::jsonb), ARRAY[$3::text],
                (CASE WHEN jsonb_typeof(custom_fields->$3) = 'array' THEN custom_fields->$3 ELSE '[]'::jsonb END) || jsonb_build_array(jsonb_build_object('name', $4::text, 'fileId', $5::text)), true),
              extra = extra || $6
        WHERE id = $1 AND board_id = $2`,
      [item.id, item.board_id, columnId, name, fileId, JSON.stringify({ lastEditedBy: v.email, lastEditedAt: new Date().toISOString(), pendingMondayPush: true })]);
  });
  const title = colTitle(columnId, b, p.fieldMappings, slug, cols[columnId]);
  await Promise.all([
    phiLog(a, 'upload_file', { clientId: item.client_id, resourceId: fileId, resource: slug, resourceType: 'file', description: `Uploaded ${name} to ${title}`, extra: { itemId: item.id, boardId: item.board_id, columnId, size: head.size } }, meta),
    logAudit(v, 'upload_file', `Uploaded a file to ${title} on a ${b.boardName || slug} item`, { itemId: item.id, boardSlug: slug, columnId, fileId }, meta),
  ]);
  return { file: { name, fileId } };
}

/** A file row the viewer may reach (its item is on one of their boards and its column is visible to them). */
async function scopedFile(v: Viewer, fileId: string) {
  if (!FILE_ID_RE.test(fileId) && !ID_RE.test(fileId)) throw missing('File');
  const a = await actorFor(v);
  const pcs = await practiceConfigs(a);
  const keys = pairKeys(pcs.flatMap(p => p.boards.map(b => ({ p, b, slug: String(b.boardSlug) }))));
  const f = (await q<Record<string, any>>(
    `SELECT f.*, s.item_name, s.fields, s.custom_fields, s.monday_updated_at FROM item_files f
       JOIN synced_board_items s ON s.id = f.item_id AND s.board_id = f.board_id AND s.client_id = f.client_id
      WHERE f.id = $1 AND f.deleted_at IS NULL AND f.client_id || '|' || f.board_id = ANY($2) LIMIT 1`, [fileId, keys]))[0];
  const e = f && entryFor(pcs, f.client_id, f.board_id);
  // The file's item must pass the board's row filter (the joined item columns stand in for the item; its id is item_id).
  if (!f || !e || (f.column_id && !visibleCols(e.b).includes(f.column_id)) || !rowVisible(a, e.p, e.b, { ...f, id: f.item_id })) throw missing('File');
  return { a, f, ...e };
}

export async function downloadUrl(v: Viewer, fileId: string, inline: boolean, meta: Meta) {
  const { a, f, slug } = await scopedFile(v, fileId);
  const [url] = await Promise.all([
    presignDownload(f.s3_key, f.file_name, inline),
    phiLog(a, 'view_file', { clientId: f.client_id, resourceId: f.id, resource: slug, resourceType: 'file', description: `${inline ? 'Viewed' : 'Downloaded'} ${f.file_name}`, extra: { itemId: f.item_id, boardId: f.board_id, columnId: f.column_id } }, meta),
  ]);
  return { url, name: f.file_name };
}

export async function deleteFile(v: Viewer, fileId: string, meta: Meta) {
  const { a, f, p, b, slug } = await scopedFile(v, fileId);
  const cols = colsOf(p, b, slug);
  if (!f.column_id || !fileCols(b, cols).includes(f.column_id)) throw forbidden('You cannot delete files in this column.');
  await tx(async c => {
    await c.query('UPDATE item_files SET deleted_at = now(), deleted_by = $2 WHERE id = $1 AND deleted_at IS NULL', [f.id, v.email]);
    await c.query(
      `UPDATE synced_board_items
          SET custom_fields = jsonb_set(custom_fields, ARRAY[$3::text],
                coalesce((SELECT jsonb_agg(e) FROM jsonb_array_elements(CASE WHEN jsonb_typeof(custom_fields->$3) = 'array' THEN custom_fields->$3 ELSE '[]'::jsonb END) e
                           WHERE e->>'fileId' IS DISTINCT FROM $4::text), '[]'::jsonb), true),
              extra = extra || $5
        WHERE id = $1 AND board_id = $2 AND custom_fields ? $3`,
      [f.item_id, f.board_id, f.column_id, f.id, JSON.stringify({ lastEditedBy: v.email, lastEditedAt: new Date().toISOString(), pendingMondayPush: true })]);
  });
  const title = colTitle(f.column_id, b, p.fieldMappings, slug, cols[f.column_id]);
  await Promise.all([
    deleteObject(f.s3_key).catch(err => console.error('[files] S3 delete failed', f.id, err)),
    phiLog(a, 'delete_file', { clientId: f.client_id, resourceId: f.id, resource: slug, resourceType: 'file', description: `Deleted ${f.file_name} from ${title}`, extra: { itemId: f.item_id, boardId: f.board_id, columnId: f.column_id } }, meta),
    logAudit(v, 'delete_file', `Deleted a file from ${title} on a ${b.boardName || slug} item`, { itemId: f.item_id, boardSlug: slug, columnId: f.column_id, fileId: f.id }, meta),
  ]);
  return { ok: true };
}
