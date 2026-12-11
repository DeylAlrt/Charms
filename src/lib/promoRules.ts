/**
 * A promo code's minimum spend, checked against the items only - delivery
 * never counts, and free bundle links count as 0. Used by the builder (on
 * screen) and both servers. The main site's cart has its own copy
 * (navilleracharms.com → Js_Folder/cart.js, minSpendProblem).
 */

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Why the code can't be used yet (with how much more to add), or null if the minimum is met. */
export function minSpendProblem(code: string, minSpend: number | null | undefined, itemsTotal: number): string | null {
  if (!minSpend || round2(itemsTotal) >= minSpend) return null;
  const more = round2(minSpend - itemsTotal);
  return `${code} needs at least AED ${minSpend.toFixed(2)} of items (delivery doesn't count). Add AED ${more.toFixed(2)} more to use it.`;
}
