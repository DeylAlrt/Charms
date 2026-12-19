import { adminRoute, bodyOf } from '@/lib/admin';
import { addPopup, listPopups, removePopup, updatePopup } from '@/lib/adminPopups';

/** The shop's pop-ups (see src/lib/adminPopups.ts). */

/** Every pop-up, past ones too. */
export const GET = adminRoute(async () => ({ popups: await listPopups() }));

/** Adds a pop-up: { place, address, starts_on, ends_on?, opens_at, closes_at, photo_path? }. */
export const POST = adminRoute(async (request) => ({ popup: await addPopup(await bodyOf(request)) }));

/** Changes a pop-up: { id, place, address, starts_on, ends_on?, opens_at, closes_at, photo_path? }. */
export const PATCH = adminRoute(async (request) => ({ popup: await updatePopup(await bodyOf(request)) }));

/** Removes a pop-up: { id }. */
export const DELETE = adminRoute(async (request) => { await removePopup(await bodyOf(request)); });
