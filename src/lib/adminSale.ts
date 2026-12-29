/**
 * Sale prices in the admin panel: a product's sale runs from the start of
 * its first day to the end of its last day, in the UAE (Asia/Dubai, UTC+4,
 * no summer time). Saved as sale_price_aed, sale_starts_at and sale_ends_at
 * (an end at midnight: the sale ends as its last day ends). See src/lib/sale.ts.
 */

const DAY = 86_400_000;
const DUBAI = 4 * 3_600_000;

/** "2026-12-28": a day as a date input gives it. */
export const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** The UAE day a moment falls on. */
const dayOf = (ms: number) => new Date(ms + DUBAI).toISOString().slice(0, 10);

/** When the sale starts: the first day's midnight in the UAE. */
export const saleStart = (firstDay: string) => new Date(Date.parse(`${firstDay}T00:00:00Z`) - DUBAI).toISOString();
/** When the sale ends: the midnight after its last day, in the UAE. */
export const saleEnd = (lastDay: string) => new Date(Date.parse(`${lastDay}T00:00:00Z`) - DUBAI + DAY).toISOString();

/** The days a saved sale runs (for the date inputs). */
export const firstDayOf = (startsAt: string) => dayOf(Date.parse(startsAt));
export const lastDayOf = (endsAt: string) => dayOf(Date.parse(endsAt) - 1);

/** Today in the UAE, and a day some days later. */
export const today = () => dayOf(Date.now());
export const daysAfter = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** "8 Jan". */
export const shortDay = (day: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));

type WithSale = { price_aed: number; sale_price_aed: number | null; sale_starts_at: string | null; sale_ends_at: string | null };

/** A product's sale that is on now or still to come (null if none, or it has ended or isn't lower than the price). */
export function saleOf(p: WithSale, now = Date.now()) {
  if (p.sale_price_aed == null || !p.sale_starts_at || !p.sale_ends_at) return null;
  if (!(p.sale_price_aed < p.price_aed) || Date.parse(p.sale_ends_at) <= now) return null;
  return {
    price: p.sale_price_aed,
    from: firstDayOf(p.sale_starts_at),
    until: lastDayOf(p.sale_ends_at),
    started: Date.parse(p.sale_starts_at) <= now,
  };
}
