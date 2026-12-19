import { randomUUID } from 'node:crypto';
import { AdminError } from './admin';
import { SUPABASE_URL } from './supabaseConfig';
import { supabase } from './supabaseServer';

/**
 * The shop's pop-ups (admin panel → Pop-ups): where and when it has a stall.
 * The main site shows the ones that haven't ended on its Pop-ups page and in
 * a "Next pop-up" strip on the homepage (NavilleraCharms/Js_Folder/popups.js),
 * reading them straight from Supabase. A pop-up runs from its first day to its
 * last (the same day for one day), opening and closing at the same times each day.
 *
 * A pop-up can have an event name ("Spot Camp 2026"), shown big on the main site
 * with the place under it; without one, the place is shown.
 *
 * It can have a Google Maps link to the place, which "Get directions" opens
 * (only Google Maps links, so a pop-up can't send visitors anywhere else).
 *
 * A pop-up can have one photo of the place, in the public "popups" bucket
 * (photos/<random>.jpg). Like review photos, it goes straight from the browser to
 * Supabase Storage with a one-time link, already made into a JPEG there.
 */

export const POPUP_EVENT_MAX = 80;
export const POPUP_PLACE_MAX = 80;
export const POPUP_ADDRESS_MAX = 200;
/** The longest a pop-up can run, in days after its first. */
export const POPUP_SPAN_MAX = 60;

export type AdminPopup = {
  id: string;
  event_name: string | null;
  place: string;
  address: string;
  map_url: string | null;
  starts_on: string;  // YYYY-MM-DD
  ends_on: string;    // YYYY-MM-DD
  opens_at: string;   // HH:MM (Supabase sends HH:MM:SS; cut to HH:MM here)
  closes_at: string;
  photo_path: string | null;
  created_at: string;
};

const COLUMNS = 'id,event_name,place,address,map_url,starts_on,ends_on,opens_at,closes_at,photo_path,created_at';
const BUCKET = 'popups';
const PHOTO_PATH = /^photos\/[0-9a-f-]{36}\.jpg$/;

/** A photo's public link. */
export const popupPhotoUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const tidy = (row: AdminPopup): AdminPopup => ({ ...row, opens_at: row.opens_at.slice(0, 5), closes_at: row.closes_at.slice(0, 5) });

/** Every pop-up, past ones too, soonest first. */
export async function listPopups(): Promise<AdminPopup[]> {
  const rows = await supabase<AdminPopup[]>(`/rest/v1/popups?select=${COLUMNS}&order=starts_on,opens_at`);
  return rows.map(tidy);
}

// ---------------------------------------------------------------------------
// Checking what the form sent
// ---------------------------------------------------------------------------

function textOf(value: unknown, what: string, max: number): string {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!text) throw new AdminError(`Please add the ${what}.`);
  if (text.length > max) throw new AdminError(`The ${what} can be at most ${max} characters.`);
  return text;
}

/** Like textOf, but it can be left empty (null). */
function optionalTextOf(value: unknown, what: string, max: number): string | null {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (text.length > max) throw new AdminError(`The ${what} can be at most ${max} characters.`);
  return text || null;
}

/** Google Maps' own addresses (the app's Share link, or the website's). */
const MAP_HOST = /^((www\.)?google\.[a-z.]{2,7}|maps\.google\.[a-z.]{2,7}|maps\.app\.goo\.gl|goo\.gl)$/i;

/** A Google Maps link, or null when left empty. */
function mapUrlOf(value: unknown): string | null {
  let text = typeof value === 'string' ? value.trim() : '';
  if (!text) return null;
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`;
  let url: URL | null = null;
  try { url = new URL(text); } catch {}
  const host = url?.hostname ?? '';
  const ok = url && MAP_HOST.test(host) && (host.endsWith('goo.gl') && !host.startsWith('maps.') ? url.pathname.startsWith('/maps/') : host.startsWith('maps.') || url.pathname.startsWith('/maps'));
  if (!url || !ok) throw new AdminError('Please paste a Google Maps link (in Google Maps: Share → Copy link).');
  url.protocol = 'https:';
  const link = url.toString();
  if (link.length > 500) throw new AdminError('That map link is too long. Please use Share → Copy link in Google Maps.');
  return link;
}

/** "2026-12-20" → the same, if it's a real day. */
function dayOf(value: unknown, what: string): string {
  const text = typeof value === 'string' ? value.trim() : '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const date = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!m || !date || date.getUTCMonth() !== +m[2] - 1 || date.getUTCDate() !== +m[3]) throw new AdminError(`Please pick the ${what}.`);
  return text;
}

/** "09:30" or "09:30:00" → "09:30". */
function timeOf(value: unknown, what: string): string {
  const text = typeof value === 'string' ? value.trim() : '';
  const m = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/.exec(text);
  if (!m) throw new AdminError(`Please pick the time it ${what}.`);
  return `${m[1]}:${m[2]}`;
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

/** The fields of a whole pop-up, checked: { event_name?, place, address, starts_on, ends_on?, opens_at, closes_at, photo_path? }. */
async function popupOf(body: Record<string, unknown>) {
  const event_name = optionalTextOf(body.event_name, 'event name', POPUP_EVENT_MAX);
  const place = textOf(body.place, 'place', POPUP_PLACE_MAX);
  const address = textOf(body.address, 'address', POPUP_ADDRESS_MAX);
  const map_url = mapUrlOf(body.map_url);
  const starts_on = dayOf(body.starts_on, 'first day');
  // No last day: a one-day pop-up
  const ends_on = body.ends_on ? dayOf(body.ends_on, 'last day') : starts_on;
  const span = daysBetween(starts_on, ends_on);
  if (span < 0) throw new AdminError('The last day is before the first day.');
  if (span > POPUP_SPAN_MAX) throw new AdminError(`A pop-up can run for at most ${POPUP_SPAN_MAX + 1} days.`);
  const opens_at = timeOf(body.opens_at, 'opens');
  const closes_at = timeOf(body.closes_at, 'closes');
  if (closes_at <= opens_at) throw new AdminError('The closing time is before the opening time.');
  const photo_path = await photoOf(body.photo_path);
  return { event_name, place, address, map_url, starts_on, ends_on, opens_at, closes_at, photo_path };
}

/** The photo already uploaded (or none): checked that it's really there. */
async function photoOf(value: unknown): Promise<string | null> {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || !PHOTO_PATH.test(value)) throw new AdminError('That photo was not found. Please pick it again.');
  const res = await fetch(popupPhotoUrl(value), { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(10000) }).catch(() => null);
  if (!res?.ok) throw new AdminError('The photo did not finish uploading. Please try again.');
  return value;
}

function idOf(value: unknown): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new AdminError('That pop-up was not found.');
  return value;
}

// ---------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------

/** A one-time link the browser uploads a pop-up's photo (a JPEG) to. */
export async function popupUploadLink(): Promise<{ uploadUrl: string; path: string }> {
  const path = `photos/${randomUUID()}.jpg`;
  const { url } = await supabase<{ url: string }>(`/storage/v1/object/upload/sign/${BUCKET}/${path}`, { method: 'POST', body: {} });
  return { uploadUrl: `${SUPABASE_URL}/storage/v1${url}`, path };
}

const removePhotos = (paths: (string | null | undefined)[]) => {
  const prefixes = paths.filter((p): p is string => !!p);
  if (!prefixes.length) return Promise.resolve();
  return supabase(`/storage/v1/object/${BUCKET}`, { method: 'DELETE', body: { prefixes } })
    .then(() => undefined)
    .catch(err => console.error('Could not remove pop-up photos:', err));
};

/** Removes photos uploaded for a pop-up that wasn't saved after all: { paths } (only ones no pop-up uses). */
export async function discardPopupUploads(body: Record<string, unknown>) {
  const paths = Array.isArray(body.paths) ? body.paths.filter((p): p is string => typeof p === 'string' && PHOTO_PATH.test(p)) : [];
  if (!paths.length) return;
  const used = await supabase<{ photo_path: string | null }[]>('/rest/v1/popups?select=photo_path&photo_path=not.is.null');
  const inUse = new Set(used.map(r => r.photo_path));
  await removePhotos(paths.filter(p => !inUse.has(p)));
}

// ---------------------------------------------------------------------------
// Adding, changing and removing
// ---------------------------------------------------------------------------

/** Adds a pop-up: { event_name?, place, address, starts_on, ends_on?, opens_at, closes_at, photo_path? }. */
export async function addPopup(body: Record<string, unknown>): Promise<AdminPopup> {
  const [row] = await supabase<AdminPopup[]>(`/rest/v1/popups?select=${COLUMNS}`, {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: await popupOf(body),
  });
  return tidy(row);
}

/** Changes a pop-up: { id, and all its fields, as when adding }. A photo it no longer uses is deleted. */
export async function updatePopup(body: Record<string, unknown>): Promise<AdminPopup> {
  const id = idOf(body.id);
  const fields = await popupOf(body);
  const [before] = await supabase<{ photo_path: string | null }[]>(`/rest/v1/popups?id=eq.${id}&select=photo_path`);
  if (!before) throw new AdminError('That pop-up was not found. It may have been removed.');
  const [row] = await supabase<AdminPopup[]>(`/rest/v1/popups?id=eq.${id}&select=${COLUMNS}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: fields,
  });
  if (!row) throw new AdminError('That pop-up was not found. It may have been removed.');
  if (before.photo_path && before.photo_path !== row.photo_path) await removePhotos([before.photo_path]);
  return tidy(row);
}

/** Removes a pop-up and its photo: { id }. */
export async function removePopup(body: Record<string, unknown>) {
  const id = idOf(body.id);
  const rows = await supabase<{ id: string; photo_path: string | null }[]>(`/rest/v1/popups?id=eq.${id}&select=id,photo_path`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  });
  if (!rows.length) throw new AdminError('That pop-up was not found. It may already be removed.');
  await removePhotos([rows[0].photo_path]);
}
