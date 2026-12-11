import { adminRoute, bodyOf } from '@/lib/admin';
import { addPromo, listPromos, updatePromo } from '@/lib/adminOrders';

export const GET = adminRoute(async () => ({ promos: await listPromos() }));

/** Adds a code: { code, percent_off, first_order_only, max_uses, expires_at }. */
export const POST = adminRoute(async (request) => ({ promo: await addPromo(await bodyOf(request)) }));

/** Changes a code: { code, ...the fields to change }. */
export const PATCH = adminRoute(async (request) => ({ promo: await updatePromo(await bodyOf(request)) }));
