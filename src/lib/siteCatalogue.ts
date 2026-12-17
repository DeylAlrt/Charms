import { currentSection } from './productNames';

/**
 * Everything sold on the main site (navilleracharms.com), keyed the same way as
 * its cart: "<section>::<image file>". Used to price main site orders on the
 * server. Comes from the Supabase products (or the backup copy) - see src/lib/products.ts.
 */

/**
 * `group` is the product's builder category - what the bundle offer goes by (linkBundle.ts).
 * `category` is its main site page ('bracelets' are ordered in a size, 'necklaces' with a
 * chain, flower and letter). `soldOutOptions`: the necklace's sold out choices (necklace.ts).
 */
export type SiteItem = { label: string; section: string; file: string; price: number; soldOut?: boolean; group?: string | null; category?: string; soldOutOptions?: unknown };

let items = new Map<string, SiteItem>();

/** An item by its cart key, "<section>::<image file>" (a cart from before a section was renamed still works). */
export function getSiteItem(key: string): SiteItem | undefined {
  const found = items.get(key);
  if (found) return found;
  const at = key.indexOf('::');
  return at < 0 ? undefined : items.get(`${currentSection(key.slice(0, at))}${key.slice(at)}`);
}

/** Switches to a new list (the products from Supabase). */
export function setSiteItems(list: SiteItem[]) {
  items = new Map(list.map(item => [`${item.section}::${item.file}`, item]));
}
