// Profile photos (avatar_key on every account table, migration 0006). The bytes live in the private S3 bucket
// under avatars/<kind>/<id>/<random>; the browser uploads with a presigned PUT and shows the photo through a
// short-lived presigned GET. Only the signed-in person's own row is ever read or changed.
import crypto from 'node:crypto';
import { one } from '../db';
import { audit, bad, type Viewer } from '../guard';
import type { Kind } from '../auth';
import { deleteObject, headObject, presignDownload, presignUpload } from '../s3';

type Meta = { ip: string; ua: string };

const TABLE: Record<Kind, string> = { admin: 'admins', practice: 'clients', internal: 'internal_users', external: 'external_users', attorney: 'attorneys' };
const TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

const cleanId = (id: string) => id.replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 120);
const prefix = (v: Viewer) => `avatars/${v.kind}/${cleanId(v.id)}/`;
const isOwnKey = (v: Viewer, key: unknown): key is string =>
  typeof key === 'string' && key.startsWith(prefix(v)) && /^[0-9a-f]{32}$/.test(key.slice(prefix(v).length));

/** Presigned URL (5 minutes) for the viewer's own photo, or null. */
export async function avatarUrl(v: Viewer): Promise<{ url: string | null }> {
  const r = await one<{ avatar_key: string | null }>(`SELECT avatar_key FROM ${TABLE[v.kind]} WHERE id = $1`, [v.id]);
  if (!r?.avatar_key) return { url: null };
  return { url: await presignDownload(r.avatar_key, 'profile-photo', true) };
}

/** Step 1: a presigned PUT for a new photo. The object is not used until confirmAvatar checks it. */
export async function avatarUpload(v: Viewer, b: any) {
  const type = typeof b?.contentType === 'string' ? b.contentType.toLowerCase() : '';
  const size = Number(b?.size);
  if (!TYPES.has(type)) throw bad('Choose a PNG, JPEG or WebP image.');
  if (!Number.isInteger(size) || size <= 0) throw bad('The file is empty.');
  if (size > MAX_AVATAR_BYTES) throw bad('Choose an image under 2 MB.');
  const key = prefix(v) + crypto.randomBytes(16).toString('hex');
  return { key, uploadUrl: await presignUpload(key, type, size), contentType: type };
}

/** Step 2: check the uploaded object, store its key and delete the previous photo. */
export async function confirmAvatar(v: Viewer, b: any, meta: Meta) {
  const key = b?.key;
  if (!isOwnKey(v, key)) throw bad('That upload does not belong to your account.');
  const head = await headObject(key);
  if (!head) throw bad('The upload did not finish. Please try again.');
  if (head.size <= 0 || head.size > MAX_AVATAR_BYTES || !TYPES.has(String(head.type || '').toLowerCase())) {
    await deleteObject(key).catch(() => {});
    throw bad('Choose a PNG, JPEG or WebP image under 2 MB.');
  }
  const t = TABLE[v.kind];
  const r = await one<{ old: string | null }>(
    `UPDATE ${t} u SET avatar_key = $2, updated_at = now() FROM (SELECT avatar_key AS old FROM ${t} WHERE id = $1) o WHERE u.id = $1 RETURNING o.old`, [v.id, key]);
  const old = r?.old;
  await Promise.all([
    old && old !== key ? deleteObject(old).catch(() => {}) : Promise.resolve(),
    audit(v, 'UPDATE_PROFILE_PHOTO', 'Changed their profile photo', { size: head.size, type: head.type }, meta),
  ]);
  return { url: await presignDownload(key, 'profile-photo', true) };
}

export async function removeAvatar(v: Viewer, meta: Meta) {
  const t = TABLE[v.kind];
  const r = await one<{ old: string | null }>(
    `UPDATE ${t} u SET avatar_key = NULL, updated_at = now() FROM (SELECT avatar_key AS old FROM ${t} WHERE id = $1) o WHERE u.id = $1 RETURNING o.old`, [v.id]);
  if (!r?.old) throw bad('You have no profile photo.');
  await Promise.all([deleteObject(r.old).catch(() => {}), audit(v, 'REMOVE_PROFILE_PHOTO', 'Removed their profile photo', {}, meta)]);
  return { url: null };
}
