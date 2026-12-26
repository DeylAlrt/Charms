/**
 * The bundle offer: 10 Premium, Dangling or Custom links (photo, locket and
 * Spotify charms count as Premium) in one order unlock up to 8
 * free Classic links. One bundle per order - more Premium links don't add more
 * free ones. The priciest Classic links in the order are the ones made free.
 *
 * Used by the builder (on screen and on the server) and the main site's
 * server. The main site's cart has its own copy of these rules
 * (navilleracharms.com → Js_Folder/cart.js, LINK_BUNDLE) - keep them the same.
 *
 * Links are sorted by their builder category in Supabase, so a gold section
 * (e.g. "Gold Premium Charms", builder category "Premium Charms") counts the
 * same as its silver one.
 */

export const PREMIUM_NEEDED = 10;
export const FREE_CLASSIC = 8;

// Builder categories (old names too, for designs saved before the rename: productNames.ts)
// (the made-to-order Custom Charms count as Premium: photo charms, lockets and Spotify charms)
const PREMIUM_GROUPS = new Set([
  'Premium Charms', 'Animals', 'Cars', 'Characters', 'Flags', 'Sports', 'Dangling Charms', 'Dangling Links',
  'Custom Charms', 'Locket Charms', 'Photo Charms', 'Locket Links', 'Spotify Charms',
]);
const CLASSIC_GROUPS = new Set(['Plain Charms', 'Colored Charms', 'Concave Charms', 'Gold Outline Charms', 'Colored Links', 'Concave Links', 'Gold Outline Links']);

export type BundleKind = 'premium' | 'classic' | null;

/** Whether a link (by its builder category) counts towards the bundle, or can be one of the free ones. */
export function bundleKind(group: string | null | undefined): BundleKind {
  if (!group) return null;
  if (PREMIUM_GROUPS.has(group)) return 'premium';
  if (CLASSIC_GROUPS.has(group)) return 'classic';
  return null;
}

/** One product in the order: `key` tells products apart, `qty` is how many links of it. */
export type BundleItem = { key: string; group: string | null | undefined; price: number; qty: number };

export type Bundle = {
  premiumCount: number;
  unlocked: boolean;
  /** Premium links still needed to unlock it (0 once unlocked). */
  premiumToGo: number;
  /** Free Classic links already in the order, and how many more can still be picked. */
  freeUsed: number;
  freeLeft: number;
  /** How many of each product (by key) are free. */
  freeQty: Map<string, number>;
  /** AED taken off. */
  saving: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function workOutBundle(items: BundleItem[]): Bundle {
  let premiumCount = 0;
  const classic: BundleItem[] = [];
  for (const item of items) {
    const kind = bundleKind(item.group);
    if (kind === 'premium') premiumCount += item.qty;
    else if (kind === 'classic') classic.push(item);
  }

  const unlocked = premiumCount >= PREMIUM_NEEDED;
  const freeQty = new Map<string, number>();
  let left = unlocked ? FREE_CLASSIC : 0;
  let saving = 0;
  // The priciest Classic links go free first (sort keeps the order for equal prices)
  for (const item of [...classic].sort((a, b) => b.price - a.price)) {
    if (left === 0) break;
    const n = Math.min(left, item.qty);
    freeQty.set(item.key, (freeQty.get(item.key) ?? 0) + n);
    saving += n * item.price;
    left -= n;
  }

  return {
    premiumCount,
    unlocked,
    premiumToGo: Math.max(PREMIUM_NEEDED - premiumCount, 0),
    freeUsed: unlocked ? FREE_CLASSIC - left : 0,
    freeLeft: left,
    freeQty,
    saving: round2(saving),
  };
}

/** The progress line shown in the cart, or null before any Premium link is added. */
export function bundleMessage(bundle: Bundle): string | null {
  if (!bundle.unlocked) {
    if (bundle.premiumCount === 0) return null;
    const s = bundle.premiumToGo === 1 ? '' : 's';
    return `${bundle.premiumCount}/${PREMIUM_NEEDED} Premium charms. Add ${bundle.premiumToGo} more Premium, Dangling or Custom charm${s} to get ${FREE_CLASSIC} Classic charms free.`;
  }
  if (bundle.freeLeft > 0) {
    return `You can now pick ${FREE_CLASSIC} free Classic charms (Plain, Colored, Concave or Outline charms). ${bundle.freeLeft} of ${FREE_CLASSIC} left.`;
  }
  return `All ${FREE_CLASSIC} free Classic charms picked. You save ${bundle.saving.toFixed(2)} AED.`;
}

/** Shown once, when the 10th Premium link goes in. */
export const BUNDLE_UNLOCKED_TEXT = `You can now pick ${FREE_CLASSIC} free Classic charms! Any Plain, Colored, Concave or Outline charms you add (up to ${FREE_CLASSIC}) are on us.`;
