/**
 * Section and builder-category names that changed (December 2026: "Links"
 * became "Charms", and the photo charms became Custom Charms with the locket
 * as its "Locket Charm" switch). The main site keeps the same list in
 * NavilleraCharms/Js_Folder/products.js.
 *
 * Products load through `withCurrentNames`, so both sites show today's names
 * whether or not supabase/migrations/20261216000000_links_to_charms.sql has
 * run, and carts or saved designs from before still work.
 */
export const RENAMED_SECTIONS: Readonly<Record<string, string>> = {
  'Photo Charms': 'Custom Charms',
  'Locket Links': 'Locket Charms',
  'Concave Links': 'Concave Charms',
  'Gold Concave Links': 'Gold Concave Charms',
  'Letter Links': 'Letter Charms',
  'Gold Letter Links': 'Gold Letter Charms',
  'Number Links': 'Number Charms',
  'Gold Number Links': 'Gold Number Charms',
  'Colored Links': 'Colored Charms',
  'Gold Colored Links': 'Gold Colored Charms',
  'Gold Outline Links': 'Gold Outline Charms',
  'Dangling Links': 'Dangling Charms',
  'Gold Dangling Links': 'Gold Dangling Charms',
  'Twin Chain Links': 'Twin Chain Charms',
  'Keychain Links': 'Keychain Charms',
};

/** The photo charms' category, and the locket shown as its "Locket Charm" switch. */
export const CUSTOM_CHARMS = 'Custom Charms';
export const LOCKET_CHARMS = 'Locket Charms';

/** Today's name for a section or builder category (old names are translated). */
export const currentSection = <T extends string | null | undefined>(name: T): T =>
  (name && RENAMED_SECTIONS[name] ? RENAMED_SECTIONS[name] : name) as T;

/** "Silver Keychain Link" → "Silver Keychain Charm". */
const currentProductName = (name: string) => name.replace(/Keychain Link$/, 'Keychain Charm');

/** Product rows with today's section, builder category and product names. */
export function withCurrentNames<T extends { name: string; section: string; builder_category: string | null }>(rows: T[]): T[] {
  return rows.map(r => ({
    ...r,
    name: currentProductName(r.name),
    section: currentSection(r.section),
    builder_category: currentSection(r.builder_category),
  }));
}
