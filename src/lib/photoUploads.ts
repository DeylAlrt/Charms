import { randomUUID } from 'node:crypto';
import { SUPABASE_URL } from './supabaseConfig';
import { secretHeaders, supabase } from './supabaseServer';
import { PHOTO_BUCKET, PHOTO_TYPES, type CharmPhoto } from './photoCharms';

/**
 * Customer photos in the private "customer-photos" bucket (server only).
 * The browser uploads the original straight to Supabase with a one-time link,
 * so its size isn't limited by Vercel; the bucket itself only takes JPG / PNG /
 * WebP up to 25 MB.
 */

/** A one-time link to upload one photo to, and the path it will have. */
export async function photoUploadLink(contentType: string): Promise<{ uploadUrl: string; path: string }> {
  const ext = PHOTO_TYPES[contentType];
  if (!ext) throw new Error('Please choose a JPG, PNG or WebP photo.');
  const path = `uploads/${randomUUID()}.${ext}`;
  const { url } = await supabase<{ url: string }>(`/storage/v1/object/upload/sign/${PHOTO_BUCKET}/${path}`, { method: 'POST', body: {} });
  return { uploadUrl: `${SUPABASE_URL}/storage/v1${url}`, path };
}

/** Throws a customer-readable Error if any of the photos was never uploaded. */
export async function checkPhotosUploaded(photos: CharmPhoto[]): Promise<void> {
  const paths = [...new Set(photos.map(p => p.path))];
  let found: boolean[];
  try {
    found = await Promise.all(paths.map(async path => {
      const res = await fetch(`${SUPABASE_URL}/storage/v1/object/info/${PHOTO_BUCKET}/${path}`, {
        headers: secretHeaders(), cache: 'no-store', signal: AbortSignal.timeout(15000),
      });
      return res.ok;
    }));
  } catch (err) {
    console.error('Could not check the customer photos:', err);
    throw new Error('Could not check your photos right now. Please try again in a moment.');
  }
  if (found.includes(false)) throw new Error('One of your photos did not finish uploading. Please remove that photo charm, add it again, and try once more.');
}

/** A link to download a customer photo, good for an hour. */
export async function signedPhotoUrl(path: string): Promise<string> {
  const { signedURL } = await supabase<{ signedURL: string }>(`/storage/v1/object/sign/${PHOTO_BUCKET}/${path}`, { method: 'POST', body: { expiresIn: 3600 } });
  return `${SUPABASE_URL}/storage/v1${signedURL}`;
}

/** How long a photo that no order uses is kept (someone may still be checking out). */
const KEEP_UNUSED_DAYS = 7;
const PAGE = 1000;
const UPLOAD_NAME = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

/**
 * Deletes photos that were uploaded over a week ago but never ended up in an
 * order (the customer changed their mind). Returns how many were deleted.
 */
export async function removeUnusedPhotos(): Promise<number> {
  const cutoff = Date.now() - KEEP_UNUSED_DAYS * 86_400_000;
  const old: { name: string; created_at: string }[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const page = await supabase<{ name: string; created_at: string | null }[]>(`/storage/v1/object/list/${PHOTO_BUCKET}`, {
      method: 'POST',
      body: { prefix: 'uploads/', limit: PAGE, offset, sortBy: { column: 'created_at', order: 'asc' } },
    });
    const older = page.filter((f): f is { name: string; created_at: string } =>
      !!f.created_at && UPLOAD_NAME.test(f.name) && Date.parse(f.created_at) < cutoff);
    old.push(...older);
    if (page.length < PAGE || older.length < page.length) break; // oldest first, so the rest are newer
  }
  if (old.length === 0) return 0;

  // Every order since a day before the oldest of them (an order is saved minutes after its photos upload)
  const since = new Date(Date.parse(old[0].created_at) - 86_400_000).toISOString();
  let used = '';
  for (let offset = 0; ; offset += PAGE) {
    const rows = await supabase<unknown[]>(`/rest/v1/orders?select=items&created_at=gte.${since}&order=created_at.asc&limit=${PAGE}&offset=${offset}`);
    used += JSON.stringify(rows);
    if (rows.length < PAGE) break;
  }

  const unused = old.map(f => `uploads/${f.name}`).filter(path => !used.includes(path));
  for (let i = 0; i < unused.length; i += 100) {
    await supabase(`/storage/v1/object/${PHOTO_BUCKET}`, { method: 'DELETE', body: { prefixes: unused.slice(i, i + 100) } });
  }
  return unused.length;
}
