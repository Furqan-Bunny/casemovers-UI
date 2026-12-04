import { route } from '@/lib/v2/guard';
import { avatarUpload, avatarUrl, confirmAvatar, removeAvatar } from '@/lib/v2/repo/avatars';

export const dynamic = 'force-dynamic';

// The signed-in person's own profile photo.
// GET -> { url } (presigned, 5 minutes, or null)
export const GET = route('any', ({ viewer }) => avatarUrl(viewer));
// POST { contentType, size } -> { key, uploadUrl } presigned PUT (image/png|jpeg|webp, max 2 MB)
export const POST = route('any', ({ viewer, body }) => avatarUpload(viewer, body));
// PUT { key } -> checks the uploaded object, saves it as the photo and deletes the old one
export const PUT = route('any', ({ viewer, body, meta }) => confirmAvatar(viewer, body, meta));
// DELETE -> removes the photo
export const DELETE = route('any', ({ viewer, meta }) => removeAvatar(viewer, meta));
