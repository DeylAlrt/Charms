import { randomUUID } from 'node:crypto';
import { AdminError } from './admin';
import { SUPABASE_URL } from './supabaseConfig';
import { supabase } from './supabaseServer';

/**
 * The homepage's customer reviews (admin panel → Reviews). Only the shop adds
 * them; the main site reads the shown ones (NavilleraCharms/Js_Folder/reviews.js).
 *
 * A review is a clip or a photo, the customer's words, or both, with their
 * name, an optional profile picture and the bracelet they're wearing.
 *
 * Files go straight from the browser to Supabase Storage with one-time links,
 * like product photos, so their size isn't limited by Vercel. The browser also
 * takes a clip's first frame (posters/…, shown while the clip loads), and turns
 * photos and profile pictures into JPEGs of a sensible size before uploading.
 */

const BUCKET = 'reviews';
export const REVIEW_NAME_MAX = 40;
export const REVIEW_QUOTE_MAX = 300;
export const REVIEW_WEARING_MAX = 80;

export type AdminReview = {
  id: string;
  name: string;
  quote: string | null;
  video_path: string | null;
  poster_path: string | null;
  photo_path: string | null;
  avatar_path: string | null;
  wearing: string | null;
  is_visible: boolean;
  sort_order: number;
  created_at: string;
};

const COLUMNS = 'id,name,quote,video_path,poster_path,photo_path,avatar_path,wearing,is_visible,sort_order,created_at';
const FILE_COLUMNS = ['video_path', 'poster_path', 'photo_path', 'avatar_path'] as const;

/** A file's public link (the admin panel shows the clips from it). */
export const reviewFileUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;

/** Every review, hidden ones too, in homepage order. */
export async function listReviews(): Promise<AdminReview[]> {
  return supabase<AdminReview[]>(`/rest/v1/reviews?select=${COLUMNS}&order=sort_order,created_at.desc`);
}

/** The pre-made bracelets on sale, for the "Wearing" choice. */
export async function braceletNames(): Promise<string[]> {
  const rows = await supabase<{ name: string }[]>('/rest/v1/products?select=name&category=eq.bracelets&is_active=eq.true&order=section,sort_order');
  return [...new Set(rows.map(r => r.name.trim()).filter(Boolean))];
}

// ---------------------------------------------------------------------------
// Uploads
// ---------------------------------------------------------------------------

const VIDEO_TYPES: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
const PICTURE_FOLDERS = { poster: 'posters', photo: 'photos', avatar: 'avatars' } as const;

const VIDEO_PATH = /^videos\/[0-9a-f-]{36}\.(mp4|webm|mov)$/;
const POSTER_PATH = /^posters\/[0-9a-f-]{36}\.jpg$/;
const PHOTO_PATH = /^photos\/[0-9a-f-]{36}\.jpg$/;
const AVATAR_PATH = /^avatars\/[0-9a-f-]{36}\.jpg$/;
const ANY_PATH = [VIDEO_PATH, POSTER_PATH, PHOTO_PATH, AVATAR_PATH];

/**
 * A one-time link the browser uploads a file to: { kind: 'video', contentType }
 * for a clip, or { kind: 'poster' | 'photo' | 'avatar' } for a JPEG.
 */
export async function reviewUploadLink(body: Record<string, unknown>): Promise<{ uploadUrl: string; path: string }> {
  const kind = String(body.kind ?? 'video');
  let path: string;
  if (kind === 'video') {
    const ext = VIDEO_TYPES[String(body.contentType)];
    if (!ext) throw new AdminError('Please upload an MP4, WebM or MOV video.');
    path = `videos/${randomUUID()}.${ext}`;
  } else if (kind === 'poster' || kind === 'photo' || kind === 'avatar') {
    path = `${PICTURE_FOLDERS[kind]}/${randomUUID()}.jpg`;
  } else {
    throw new AdminError('Unknown kind of file.');
  }
  const { url } = await supabase<{ url: string }>(`/storage/v1/object/upload/sign/${BUCKET}/${path}`, { method: 'POST', body: {} });
  return { uploadUrl: `${SUPABASE_URL}/storage/v1${url}`, path };
}

/** Whether an uploaded file is really there. */
async function uploaded(path: string) {
  const res = await fetch(reviewFileUrl(path), { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(10000) }).catch(() => null);
  return !!res?.ok;
}

const removeFiles = (paths: (string | null | undefined)[]) => {
  const prefixes = paths.filter((p): p is string => !!p);
  if (!prefixes.length) return Promise.resolve();
  return supabase(`/storage/v1/object/${BUCKET}`, { method: 'DELETE', body: { prefixes } })
    .then(() => undefined)
    .catch(err => console.error('Could not remove review files:', err));
};

// ---------------------------------------------------------------------------
// Checking what the admin typed
// ---------------------------------------------------------------------------

const nameOf = (value: unknown) => {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!name) throw new AdminError('Please add the customer’s name, e.g. “Sara M.”');
  if (name.length > REVIEW_NAME_MAX) throw new AdminError(`Names can be up to ${REVIEW_NAME_MAX} letters.`);
  return name;
};

const quoteOf = (value: unknown) => {
  const quote = typeof value === 'string' ? value.trim().replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : '';
  if (quote.length > REVIEW_QUOTE_MAX) throw new AdminError(`Reviews can be up to ${REVIEW_QUOTE_MAX} letters.`);
  return quote || null;
};

const wearingOf = (value: unknown) => {
  const wearing = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (wearing.length > REVIEW_WEARING_MAX) throw new AdminError('That bracelet name is too long.');
  return wearing || null;
};

const idOf = (value: unknown) => {
  if (typeof value !== 'string' || !/^[0-9a-f-]{36}$/.test(value)) throw new AdminError('That review was not found.');
  return value;
};

const pathOf = (value: unknown, pattern: RegExp, missing: string) => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || !pattern.test(value)) throw new AdminError(missing);
  return value;
};

/** The clip (and its first frame) or the photo: { video_path?, poster_path?, photo_path? }. */
async function mediaOf(body: Record<string, unknown>) {
  const video = pathOf(body.video_path, VIDEO_PATH, 'That video was not found. Please pick it again.');
  const poster = pathOf(body.poster_path, POSTER_PATH, 'That video was not found. Please pick it again.');
  const photo = pathOf(body.photo_path, PHOTO_PATH, 'That photo was not found. Please pick it again.');
  if (video && photo) throw new AdminError('A review has a video or a photo, not both.');
  if (poster && !video) throw new AdminError('That video was not found. Please pick it again.');
  if (video && !(await uploaded(video))) throw new AdminError('The video did not finish uploading. Please try again.');
  if (photo && !(await uploaded(photo))) throw new AdminError('The photo did not finish uploading. Please try again.');
  return { video_path: video, poster_path: poster, photo_path: photo };
}

async function avatarOf(value: unknown) {
  const avatar = pathOf(value, AVATAR_PATH, 'That profile picture was not found. Please pick it again.');
  if (avatar && !(await uploaded(avatar))) throw new AdminError('The profile picture did not finish uploading. Please try again.');
  return avatar;
}

const NEEDS_SOMETHING = 'Please add a video, a photo or the customer’s words.';

// ---------------------------------------------------------------------------
// Adding, changing, ordering, removing
// ---------------------------------------------------------------------------

/**
 * Adds a review, first on the homepage: { name, quote?, wearing?, avatar_path?,
 * video_path + poster_path or photo_path (the files already uploaded), and
 * is_visible (false keeps it hidden until it's switched on; shown if left out) }.
 */
export async function addReview(body: Record<string, unknown>): Promise<AdminReview> {
  const name = nameOf(body.name);
  const quote = quoteOf(body.quote);
  const wearing = wearingOf(body.wearing);
  const media = await mediaOf(body);
  if (!media.video_path && !media.photo_path && !quote) throw new AdminError(NEEDS_SOMETHING);
  const avatar_path = await avatarOf(body.avatar_path);

  const first = await supabase<{ sort_order: number }[]>('/rest/v1/reviews?select=sort_order&order=sort_order&limit=1');
  const [row] = await supabase<AdminReview[]>(`/rest/v1/reviews?select=${COLUMNS}`, {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: { name, quote, wearing, avatar_path, ...media, is_visible: body.is_visible !== false, sort_order: (first[0]?.sort_order ?? 1) - 1 },
  });
  return row;
}

/**
 * Changes a review: { id, name?, quote?, wearing?, is_visible?, avatar_path? }.
 * Giving video_path or photo_path (with poster_path for a clip) swaps its
 * video or photo; giving them as null takes it away (words only). Files it no
 * longer uses are deleted.
 */
export async function updateReview(body: Record<string, unknown>): Promise<AdminReview> {
  const id = idOf(body.id);
  const [current] = await supabase<AdminReview[]>(`/rest/v1/reviews?id=eq.${id}&select=${COLUMNS}`);
  if (!current) throw new AdminError('That review was not found. It may have been removed.');

  const fields: Partial<AdminReview> = {};
  if ('name' in body) fields.name = nameOf(body.name);
  if ('quote' in body) fields.quote = quoteOf(body.quote);
  if ('wearing' in body) fields.wearing = wearingOf(body.wearing);
  if ('is_visible' in body) fields.is_visible = body.is_visible === true;
  if ('video_path' in body || 'photo_path' in body) Object.assign(fields, await mediaOf(body));
  if ('avatar_path' in body) fields.avatar_path = await avatarOf(body.avatar_path);
  if (!Object.keys(fields).length) throw new AdminError('Nothing to change.');

  const after = { ...current, ...fields };
  if (!after.video_path && !after.photo_path && !after.quote) throw new AdminError(NEEDS_SOMETHING);

  const [row] = await supabase<AdminReview[]>(`/rest/v1/reviews?id=eq.${id}&select=${COLUMNS}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: fields,
  });
  if (!row) throw new AdminError('That review was not found. It may have been removed.');
  // The files it had before and doesn't use now
  const kept = new Set(FILE_COLUMNS.map(c => row[c]));
  await removeFiles(FILE_COLUMNS.map(c => current[c]).filter(p => !kept.has(p)));
  return row;
}

/** Moves a review one place earlier or later on the homepage: { id, direction: 'earlier' | 'later' }. Returns them all. */
export async function moveReview(body: Record<string, unknown>): Promise<AdminReview[]> {
  const id = idOf(body.id);
  const list = await listReviews();
  const at = list.findIndex(r => r.id === id);
  if (at < 0) throw new AdminError('That review was not found. It may have been removed.');
  const to = body.direction === 'earlier' ? at - 1 : at + 1;
  if (to < 0 || to >= list.length) return list;
  [list[at], list[to]] = [list[to], list[at]];
  // Number them again 1, 2, 3… so equal numbers never leave the order to chance
  await Promise.all(list.map((r, i) => (r.sort_order === i + 1 ? null
    : supabase(`/rest/v1/reviews?id=eq.${r.id}`, { method: 'PATCH', body: { sort_order: i + 1 } }))));
  return list.map((r, i) => ({ ...r, sort_order: i + 1 }));
}

/** Removes a review and its files: { id }. */
export async function removeReview(body: Record<string, unknown>) {
  const id = idOf(body.id);
  const rows = await supabase<AdminReview[]>(`/rest/v1/reviews?id=eq.${id}&select=${COLUMNS}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  });
  if (!rows.length) throw new AdminError('That review was not found. It may already be removed.');
  await removeFiles(FILE_COLUMNS.map(c => rows[0][c]));
}

/** Removes files uploaded for a review that was never added or saved (the admin gave up): { paths }. */
export async function discardUploads(body: Record<string, unknown>) {
  const paths = Array.isArray(body.paths) ? body.paths.filter((p): p is string => typeof p === 'string' && ANY_PATH.some(re => re.test(p))) : [];
  if (!paths.length) return;
  // Only files no review uses
  const used = await supabase<Record<string, string | null>[]>(`/rest/v1/reviews?select=${FILE_COLUMNS.join(',')}`);
  const inUse = new Set(used.flatMap(r => FILE_COLUMNS.map(c => r[c])));
  await removeFiles(paths.filter(p => !inUse.has(p)));
}
