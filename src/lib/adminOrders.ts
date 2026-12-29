import { AdminError } from './admin';
import { supabase } from './supabaseServer';
import { PHOTO_BUCKET } from './photoCharms';
import { settleRecentZiinaOrders } from './ziinaConfirm';

/** The admin panel's orders and promo codes. */

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

/**
 * The statuses the admin works with: To confirm (Cash on Delivery / Bank
 * Transfer), Paid, Cancelled. A card (Ziina) order is 'awaiting_payment'
 * until Ziina confirms it, and isn't listed until then.
 */
export const ORDER_STATUSES = ['pending', 'paid', 'cancelled'] as const;

const ORDER_COLUMNS = [
  'id', 'order_number', 'created_at', 'source', 'status', 'payment_method', 'customer_name', 'email', 'phone',
  'address', 'delivery_text', 'bracelet_size', 'base_color', 'items', 'discount_code', 'subtotal_aed', 'discount_aed',
  'delivery_fee_aed', 'total_aed', 'notes', 'email_sent_at', 'cancel_reason', 'cancelled_by',
].join(',');

/**
 * The latest orders (newest first), optionally only those with one status.
 * Recent card payments are checked with Ziina first, so paid ones show as Paid.
 */
export async function listOrders(status: string | null) {
  await settleRecentZiinaOrders();
  const filter = status && ORDER_STATUSES.includes(status as never) ? `&status=eq.${status}` : '&status=neq.awaiting_payment';
  return supabase<unknown[]>(`/rest/v1/orders?select=${ORDER_COLUMNS}${filter}&order=created_at.desc&limit=300`);
}

/** How many orders are waiting to be confirmed (the number by Orders in the menu). */
export async function countToConfirm() {
  const rows = await supabase<{ id: string }[]>('/rest/v1/orders?select=id&status=eq.pending&limit=1000');
  return rows.length;
}

/**
 * Changes an order's status. Cancelling gives its promo code use back (the
 * database does that); a cancelled order stays cancelled.
 */
export async function setOrderStatus(id: unknown, status: unknown) {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) throw new AdminError('That order was not found.');
  if (!ORDER_STATUSES.includes(status as never)) throw new AdminError('Please pick a status.');
  const rows = await supabase<unknown[]>(`/rest/v1/orders?id=eq.${id}&status=in.(pending,paid)&select=${ORDER_COLUMNS}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: { status },
  });
  if (rows.length === 0) throw new AdminError('A cancelled order can’t be changed. Ask the customer to order again.');
  return rows[0];
}

/**
 * Deletes an order for good, with its customer photos. An order that isn't
 * cancelled yet is cancelled first, so its stock and promo code use are given
 * back (the database does that on cancelling).
 */
export async function deleteOrder(id: unknown) {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) throw new AdminError('That order was not found.');
  const [order] = await supabase<{ status: string; items: unknown }[]>(`/rest/v1/orders?id=eq.${id}&select=status,items`);
  if (!order) throw new AdminError('That order was not found. It may already be deleted.');
  if (order.status !== 'cancelled') {
    await supabase(`/rest/v1/orders?id=eq.${id}`, { method: 'PATCH', body: { status: 'cancelled', cancelled_by: 'shop' } });
  }
  await supabase(`/rest/v1/orders?id=eq.${id}`, { method: 'DELETE' });

  const photos = [...new Set(JSON.stringify(order.items ?? null).match(/uploads\/[0-9a-f-]{36}\.(?:jpg|png|webp)/g) ?? [])];
  if (photos.length) {
    await supabase(`/storage/v1/object/${PHOTO_BUCKET}`, { method: 'DELETE', body: { prefixes: photos } })
      .catch(err => console.error('Order deleted, but its photos could not be:', err));
  }
}

// ---------------------------------------------------------------------------
// Promo codes
// ---------------------------------------------------------------------------

// first_order_only is only listed: new codes can't be first-order-only any more (every code
// already works once per customer). The homepage's NEWBABE keeps it, as advertised.
const PROMO_COLUMNS = 'code,percent_off,min_spend_aed,first_order_only,expires_at,max_uses,times_used,is_active,created_at';

export function listPromos() {
  return supabase<unknown[]>(`/rest/v1/discount_codes?select=${PROMO_COLUMNS}&order=created_at.desc`);
}

const codeOf = (value: unknown) => {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!/^[A-Z0-9_-]{2,30}$/.test(code)) throw new AdminError('Codes are 2–30 letters or numbers, no spaces.');
  return code;
};

/** The promo fields in `input`, checked. */
function promoFields(input: Record<string, unknown>, partial: boolean) {
  const out: Record<string, unknown> = {};
  const has = (k: string) => k in input || !partial;
  if (has('percent_off')) {
    const p = Number(input.percent_off);
    if (!(p > 0 && p <= 100)) throw new AdminError('The discount must be more than 0% and at most 100%.');
    out.percent_off = Math.round(p * 100) / 100;
  }
  if (has('is_active')) out.is_active = input.is_active !== false;
  if (has('max_uses')) {
    if (input.max_uses === '' || input.max_uses == null) out.max_uses = null;
    else {
      const n = Number(input.max_uses);
      if (!Number.isInteger(n) || n < 1) throw new AdminError('Max uses must be a whole number (or empty for unlimited).');
      out.max_uses = n;
    }
  }
  if (has('min_spend_aed')) {
    // AED of items the order needs (delivery doesn't count); empty = no minimum
    if (input.min_spend_aed === '' || input.min_spend_aed == null) out.min_spend_aed = null;
    else {
      const n = Number(input.min_spend_aed);
      if (!(n > 0 && n <= 100000)) throw new AdminError('The minimum spend must be more than 0 AED (or empty for none).');
      out.min_spend_aed = Math.round(n * 100) / 100;
    }
  }
  if (has('expires_at')) {
    // A date (yyyy-mm-dd): the code works until the end of that day, UAE time
    if (input.expires_at === '' || input.expires_at == null) out.expires_at = null;
    else if (typeof input.expires_at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.expires_at)) out.expires_at = `${input.expires_at}T23:59:59+04:00`;
    else throw new AdminError('Please pick an end date (or leave it empty).');
  }
  return out;
}

export async function addPromo(input: Record<string, unknown>) {
  const code = codeOf(input.code);
  const existing = await supabase<unknown[]>(`/rest/v1/discount_codes?select=code&code=eq.${encodeURIComponent(code)}`);
  if (existing.length) throw new AdminError(`${code} already exists.`);
  const [row] = await supabase<unknown[]>(`/rest/v1/discount_codes?select=${PROMO_COLUMNS}`, {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: { code, ...promoFields(input, false) },
  });
  return row;
}

export async function updatePromo(input: Record<string, unknown>) {
  const code = codeOf(input.code);
  const fields = promoFields(input, true);
  if (Object.keys(fields).length === 0) throw new AdminError('Nothing to change.');
  const [row] = await supabase<unknown[]>(`/rest/v1/discount_codes?code=eq.${encodeURIComponent(code)}&select=${PROMO_COLUMNS}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: fields,
  });
  if (!row) throw new AdminError('That code was not found.');
  return row;
}
