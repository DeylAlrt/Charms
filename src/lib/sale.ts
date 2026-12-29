/**
 * Sale prices (e.g. the End of Year Clearance Sale, 28 Dec – 8 Jan).
 *
 * A product is on sale when Supabase gives it a sale_price_aed lower than its
 * price_aed and now is between sale_starts_at and sale_ends_at. While it is,
 * its price_aed becomes the sale price everywhere (the builder, the shop,
 * checkout and the bundle) and was_price_aed keeps the normal price, so it
 * can be shown crossed out. The normal price is never changed in Supabase, so
 * the sale ends on its own. The main site does the same (NavilleraCharms
 * Js_Folder/products.js → withSale).
 */

export type SaleColumns = {
  sale_price_aed?: number | string | null;
  sale_starts_at?: string | null;
  sale_ends_at?: string | null;
  /** Set by withSale: the normal price, while the sale price is in price_aed. */
  was_price_aed?: number;
};

export const SALE_COLUMNS = 'sale_price_aed,sale_starts_at,sale_ends_at';

/** Whether a product's sale is on at `now`. */
export function isOnSale(row: SaleColumns & { price_aed: number | string }, now = Date.now()): boolean {
  if (row.sale_price_aed == null || row.sale_price_aed === '') return false;
  const sale = Number(row.sale_price_aed);
  if (!Number.isFinite(sale) || sale < 0 || sale >= Number(row.price_aed)) return false;
  const starts = row.sale_starts_at ? Date.parse(row.sale_starts_at) : -Infinity;
  const ends = row.sale_ends_at ? Date.parse(row.sale_ends_at) : Infinity;
  return starts <= now && now < ends;
}

/** The products with today's prices: a product on sale costs its sale price, and keeps its normal price in was_price_aed. */
export function withSale<T extends SaleColumns & { price_aed: number | string }>(rows: T[], now = Date.now()): T[] {
  return rows.map(r => (isOnSale(r, now) ? { ...r, price_aed: Number(r.sale_price_aed), was_price_aed: Number(r.price_aed) } : r));
}

/** When the sale ends (the latest end of the products on sale now), or null when nothing is on sale. */
export function saleEndsAt(rows: (SaleColumns & { price_aed: number | string })[]): string | null {
  let last: number | null = null;
  for (const r of rows) {
    if (r.was_price_aed == null || !r.sale_ends_at) continue;
    const t = Date.parse(r.sale_ends_at);
    if (Number.isFinite(t) && (last === null || t > last)) last = t;
  }
  return last === null ? null : new Date(last).toISOString();
}
