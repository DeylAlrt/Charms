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
