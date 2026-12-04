// Private S3 bucket for item files and profile photos (live mode). Server-only.
// Credentials come from the default AWS chain: the local AWS profile in development,
// the task role when the app runs on AWS. Browsers only ever get short-lived presigned URLs.
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export const BUCKET = () => {
  const b = process.env.PREVIEW_S3_BUCKET;
  if (!b) throw new Error('PREVIEW_S3_BUCKET is not set');
  return b;
};

let client: S3Client | null = null;
const s3 = () => (client ??= new S3Client({ region: process.env.PREVIEW_S3_REGION || 'us-east-2' }));

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const SAFE_NAME = /[^A-Za-z0-9._ -]+/g;
export const cleanFileName = (name: string) => (name.replace(SAFE_NAME, '_').trim().slice(0, 150) || 'file');

/** Presigned PUT the browser uses to upload straight to S3 (5 minutes). */
export function presignUpload(key: string, contentType: string, size: number) {
  return getSignedUrl(s3(), new PutObjectCommand({ Bucket: BUCKET(), Key: key, ContentType: contentType, ContentLength: size }), { expiresIn: 300 });
}

/** Presigned GET for viewing or downloading (5 minutes). */
export function presignDownload(key: string, fileName: string, inline = false) {
  const disp = `${inline ? 'inline' : 'attachment'}; filename="${cleanFileName(fileName).replace(/"/g, '')}"`;
  return getSignedUrl(s3(), new GetObjectCommand({ Bucket: BUCKET(), Key: key, ResponseContentDisposition: disp }), { expiresIn: 300 });
}

export async function headObject(key: string): Promise<{ size: number; type?: string } | null> {
  try {
    const r = await s3().send(new HeadObjectCommand({ Bucket: BUCKET(), Key: key }));
    return { size: Number(r.ContentLength ?? 0), type: r.ContentType };
  } catch {
    return null;
  }
}

export async function putObject(key: string, body: Buffer, contentType: string) {
  await s3().send(new PutObjectCommand({ Bucket: BUCKET(), Key: key, Body: body, ContentType: contentType }));
}

export async function deleteObject(key: string) {
  await s3().send(new DeleteObjectCommand({ Bucket: BUCKET(), Key: key }));
}
