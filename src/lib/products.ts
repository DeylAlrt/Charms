import { applyBuilderProducts, isRowSoldOut, productFile, type ProductRow } from '@/components/liveProducts';
import { setSiteItems } from './siteCatalogue';
import { withCurrentNames } from './productNames';
import backup from '@/data/products-backup.json';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabaseConfig';

/**
 * Reads the products from Supabase (server only).
 *
 * Kept for up to a minute, so a change saved in the Supabase dashboard shows
 * on the sites within about a minute without slowing every page down. If
 * Supabase can't be reached, the daily backup copy (src/data/products-backup.json,
 * made by scripts/backup-products.mjs) is used instead, so the sites never break.
 */

const REFRESH_SECONDS = 60;

const COLUMNS = 'name,category,section,builder_category,kind,metal,price_aed,image_path,image_url,sold_out,sort_order,picture,sold_out_options';

/** The active products, or null if Supabase couldn't be reached. */
export async function fetchProducts(): Promise<ProductRow[] | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/products?select=${COLUMNS}&order=sort_order`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
      next: { revalidate: REFRESH_SECONDS, tags: ['products'] },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Supabase answered ${res.status}: ${await res.text()}`);
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) throw new Error('No products came back');
    return rows as ProductRow[];
  } catch (err) {
    console.error('Could not load products from Supabase. Using the backup copy:', err);
    return null;
  }
}

/** The products (with today's names, productNames.ts): from Supabase, or the backup copy if Supabase can't be reached. */
export async function getProducts(): Promise<ProductRow[]> {
  return withCurrentNames((await fetchProducts()) ?? (backup.products as ProductRow[]));
}

/** Loads the products and switches the order checks (builder and main site) to them. Call before pricing an order. */
export async function loadLiveProducts(): Promise<void> {
  const rows = await getProducts();
  applyBuilderProducts(rows);
  setSiteItems(rows.map(r => ({
    label: r.name,
    section: r.section,
    file: productFile(r),
    price: Number(r.price_aed),
    soldOut: isRowSoldOut(r),
    group: r.builder_category,
    category: r.category,
    soldOutOptions: r.sold_out_options,
  })));
}
