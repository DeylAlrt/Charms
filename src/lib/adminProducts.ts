import { revalidateTag } from 'next/cache';
import { randomUUID } from 'node:crypto';
import { makePictures, pictureBase } from './charmPictures.mjs';
import { AdminError } from './admin';
import { DESCRIPTION_MAX } from './productLimits';
import { isDay, saleEnd, saleStart } from './adminSale';
import { cleanSoldOutOptions, type SoldOutOptions } from './necklace';
import { SUPABASE_URL } from './supabaseConfig';
import { secretHeaders, supabase } from './supabaseServer';

/**
 * The admin panel's products: listing (hidden ones too), adding, editing, and
 * making the pictures from an uploaded photo.
 *
 * A photo goes straight from the browser to Supabase Storage (originals/…,
 * with a one-time upload link from uploadLink()), so its size isn't limited
 * by Vercel. The server then makes the photo, thumbnail and bracelet pictures
 * from it (charmPictures.mjs), like scripts/upload-pictures.mjs did.
 */

const BUCKET = 'charms';
export const CATEGORIES = ['links', 'bracelets', 'necklaces', 'watch', 'keychain'] as const;
export const KINDS = ['charm', 'plain', 'twin_chain', 'dangling', 'magnet', 'watch', 'other'] as const;

export type AdminProduct = {
  id: string;
  name: string;
  category: string;
  section: string;
  builder_category: string | null;
  kind: string;
  metal: 'silver' | 'gold' | null;
  price_aed: number;
  image_path: string | null;
  image_url: string | null;
  sold_out: boolean;
  is_active: boolean;
  sort_order: number;
  /** Shown in a pre-made bracelet's (or the necklace's) popup on the main site; null = none. */
  description: string | null;
  /** The necklace's sold out chains, flowers and letters (necklace.ts). */
  sold_out_options: SoldOutOptions;
  /** Its sale (src/lib/sale.ts): the price while it runs, from its start until its end; null = none. */
  sale_price_aed: number | null;
  sale_starts_at: string | null;
  sale_ends_at: string | null;
};

const COLUMNS = 'id,name,category,section,builder_category,kind,metal,price_aed,image_path,image_url,sold_out,is_active,sort_order,description,sold_out_options,sale_price_aed,sale_starts_at,sale_ends_at';

type Row = AdminProduct;
const toProduct = (row: Row): AdminProduct => ({
  ...row,
  price_aed: Number(row.price_aed),
  sale_price_aed: row.sale_price_aed == null ? null : Number(row.sale_price_aed),
  sold_out_options: cleanSoldOutOptions(row.sold_out_options),
});

/** Every product, hidden ones included. */
export async function listProducts(): Promise<AdminProduct[]> {
  const rows = await supabase<Row[]>(`/rest/v1/products?select=${COLUMNS}&order=category,section,sort_order`);
  return rows.map(toProduct);
}

// ---------------------------------------------------------------------------
// Checking what the admin typed
// ---------------------------------------------------------------------------

const str = (value: unknown, field: string, max = 80) => {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) throw new AdminError(`Please fill in the ${field}.`);
  if (s.length > max) throw new AdminError(`The ${field} is too long (at most ${max} characters).`);
  return s;
};

/**
 * The editable fields in `input`, checked. With `partial`, only the fields
 * given are checked (an edit); otherwise all are required (a new product).
 */
export function cleanFields(input: Record<string, unknown>, partial: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const has = (k: string) => k in input || !partial;

  if (has('name')) out.name = str(input.name, 'name');
  if (has('section')) out.section = str(input.section, 'section');
  if (has('category')) {
    if (!CATEGORIES.includes(input.category as never)) throw new AdminError('Please pick a collection page.');
    out.category = input.category;
  }
  if (has('builder_category')) {
    const b = typeof input.builder_category === 'string' ? input.builder_category.trim() : '';
    if (b.length > 80) throw new AdminError('The builder category is too long.');
    out.builder_category = b || null;
  }
  if (has('kind')) {
    if (!KINDS.includes(input.kind as never)) throw new AdminError('Please pick how it sits on the bracelet.');
    out.kind = input.kind;
  }
  if (has('metal')) {
    if (input.metal !== 'silver' && input.metal !== 'gold' && input.metal != null && input.metal !== '') throw new AdminError('Metal must be silver, gold or none.');
    out.metal = input.metal || null;
  }
  if (has('price_aed')) {
    const price = Number(input.price_aed);
    if (input.price_aed === '' || input.price_aed == null || !Number.isFinite(price) || price < 0 || price > 100000) throw new AdminError('Please enter a price (0 or more).');
    out.price_aed = Math.round(price * 100) / 100;
  }
  if ('description' in input) {
    const d = typeof input.description === 'string' ? input.description.trim() : '';
    if (d.length > DESCRIPTION_MAX) throw new AdminError(`The description is too long (at most ${DESCRIPTION_MAX} characters).`);
    out.description = d || null;
  }
  if ('sold_out' in input) out.sold_out = input.sold_out === true;
  if ('sold_out_options' in input) out.sold_out_options = cleanSoldOutOptions(input.sold_out_options);
  if ('is_active' in input) out.is_active = input.is_active === true;
  Object.assign(out, cleanSale(input));
  if ('sort_order' in input) {
    const n = Number(input.sort_order);
    if (!Number.isInteger(n)) throw new AdminError('The position must be a whole number.');
    out.sort_order = n;
  }
  return out;
}

/**
 * The sale fields, if given: sale_price_aed (empty = no sale) and the days it
 * runs, sale_from and sale_until (date inputs, UAE days; until = its last day).
 */
function cleanSale(input: Record<string, unknown>): Record<string, unknown> {
  if (!('sale_price_aed' in input)) return {};
  const v = input.sale_price_aed;
  if (v === '' || v == null) return { sale_price_aed: null, sale_starts_at: null, sale_ends_at: null };
  const price = Number(v);
  if (!Number.isFinite(price) || price < 0 || price > 100000) throw new AdminError('Please enter a sale price (0 or more), or leave it empty for no sale.');
  if (!isDay(input.sale_from) || !isDay(input.sale_until)) throw new AdminError('Please pick the first and last day of the sale.');
  if (input.sale_until < input.sale_from) throw new AdminError('The sale’s last day can’t be before its first day.');
  return { sale_price_aed: Math.round(price * 100) / 100, sale_starts_at: saleStart(input.sale_from), sale_ends_at: saleEnd(input.sale_until) };
}

/** A sale price has to be lower than the price, or the sites ignore it. */
function checkSaleBelowPrice(fields: Record<string, unknown>, currentPrice?: number) {
  const sale = fields.sale_price_aed, price = (fields.price_aed as number | undefined) ?? currentPrice;
  if (typeof sale === 'number' && price !== undefined && !(sale < price)) {
    throw new AdminError(`The sale price has to be lower than the price (${price.toFixed(2)} AED).`);
  }
}

// ---------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------

const PHOTO_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** A one-time link the browser uploads a photo to (originals/<random>.<ext>). */
export async function uploadLink(contentType: string): Promise<{ uploadUrl: string; original: string }> {
  const ext = PHOTO_TYPES[contentType];
  if (!ext) throw new AdminError('Please upload a PNG, JPG or WebP photo.');
  const original = `originals/${randomUUID()}.${ext}`;
  const { url } = await supabase<{ url: string }>(`/storage/v1/object/upload/sign/${BUCKET}/${original}`, { method: 'POST', body: {} });
  return { uploadUrl: `${SUPABASE_URL}/storage/v1${url}`, original };
}

/** How the pictures are made for a product: on the bracelet or not, and how. */
const pictureKind = (p: { builder_category: unknown; kind: unknown }) =>
  !p.builder_category ? 'photo' : p.kind === 'twin_chain' ? 'twin' : p.kind === 'watch' ? 'watch' : 'link';

/** Letters, digits, spaces and a few safe signs - for picture paths. */
const safe = (s: string) => s.replace(/[^A-Za-z0-9 _()-]/g, '').replace(/\s+/g, ' ').trim() || 'Product';

async function putPicture(path: string, buffer: Buffer) {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`, {
    method: 'POST',
    headers: { ...secretHeaders(), 'Content-Type': 'image/webp', 'Cache-Control': 'max-age=86400', 'x-upsert': 'true' },
    body: new Uint8Array(buffer),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Uploading ${path} failed (${res.status}): ${await res.text()}`);
}

/**
 * Makes and uploads every picture from an uploaded original. Each new photo gets
 * a new name, so no one sees an old copy from their browser's cache.
 * Returns the product's new image_path and picture, and why there's no
 * bracelet picture (if there isn't one).
 */
async function makeProductPictures(original: string, product: { name: string; section: string; builder_category: unknown; kind: unknown }) {
  if (!/^originals\/[0-9a-f-]{36}\.(png|jpg|webp)$/.test(original)) throw new AdminError('That upload was not found. Please pick the photo again.');
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${original}`, { headers: secretHeaders(), cache: 'no-store', signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new AdminError('The photo did not finish uploading. Please try again.');
  const input = Buffer.from(await res.arrayBuffer());

  let made;
  try {
    made = await makePictures(input, { kind: pictureKind(product), clearBackground: true });
  } catch (err) {
    console.error('Could not read the uploaded photo:', err);
    throw new AdminError('That photo could not be read. Please try another one.');
  }

  const imagePath = `${safe(product.section)}/${safe(product.name)} ${randomUUID().slice(0, 6)}.webp`;
  const base = pictureBase(imagePath);
  await putPicture(`photos/${base}.webp`, made.photo);
  await putPicture(`thumbs/${base}.webp`, made.thumb);
  for (const [suffix, buffer] of Object.entries(made.strips)) await putPicture(`strip/${base}${suffix}.webp`, buffer as Buffer);
  return { image_path: imagePath, image_url: null, picture: made.picture, problem: made.problem as string | null };
}

const tellSites = () => revalidateTag('products');

// ---------------------------------------------------------------------------
// Adding and editing
// ---------------------------------------------------------------------------

/** Adds a product (its photo already uploaded to `original`). */
export async function addProduct(input: Record<string, unknown>) {
  const fields = cleanFields(input, false);
  checkSaleBelowPrice(fields);
  if (typeof input.original !== 'string') throw new AdminError('Please add a photo.');
  // Listed last in its section
  const last = await supabase<{ sort_order: number }[]>(`/rest/v1/products?select=sort_order&section=eq.${encodeURIComponent(String(fields.section))}&order=sort_order.desc&limit=1`);
  const { problem, ...pictures } = await makeProductPictures(input.original, fields as never);
  const [row] = await supabase<Row[]>(`/rest/v1/products?select=${COLUMNS}`, {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: { ...fields, ...pictures, sort_order: (last[0]?.sort_order ?? 0) + 1 },
  });
  tellSites();
  return { product: toProduct(row), problem: fields.builder_category ? problem : null };
}

/** Changes a product's fields, and its photo if a new `original` was uploaded. */
export async function updateProduct(id: unknown, input: Record<string, unknown>) {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) throw new AdminError('That product was not found.');
  const fields = cleanFields(input, true);
  let problem: string | null = null;
  const needsCurrent = typeof input.original === 'string' || (typeof fields.sale_price_aed === 'number' && fields.price_aed === undefined);
  const [current] = needsCurrent ? await supabase<Row[]>(`/rest/v1/products?select=${COLUMNS}&id=eq.${id}`) : [];
  if (needsCurrent && !current) throw new AdminError('That product was not found.');
  checkSaleBelowPrice(fields, current ? Number(current.price_aed) : undefined);
  if (typeof input.original === 'string') {
    // The pictures depend on the product's name, section and kind: use the new ones where given
    const made = await makeProductPictures(input.original, { ...current, ...fields } as never);
    ({ problem } = made);
    Object.assign(fields, { image_path: made.image_path, image_url: made.image_url, picture: made.picture });
    if (!({ ...current, ...fields }).builder_category) problem = null;
  }
  if (Object.keys(fields).length === 0) throw new AdminError('Nothing to change.');
  const [row] = await supabase<Row[]>(`/rest/v1/products?id=eq.${id}&select=${COLUMNS}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: fields,
  });
  if (!row) throw new AdminError('That product was not found.');
  tellSites();
  return { product: toProduct(row), problem };
}

/**
 * Several products at once (the admin's "select and act" bar): sold out or in
 * stock, or one price and/or sale (as setPrices), the same for every one.
 */
export async function setManyProducts(ids: unknown, input: Record<string, unknown>) {
  if (!Array.isArray(ids) || ids.length === 0) throw new AdminError('Please select at least one product.');
  if (ids.length > 500) throw new AdminError('Too many products at once. Please select fewer.');
  if (!ids.every(id => typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id))) throw new AdminError('Some of those products were not found.');
  const where = `id=in.(${[...new Set(ids)].join(',')})`;
  if (!('sold_out' in input)) return setPrices(where, input, 'Those products were not found. They may have been deleted.');
  if (typeof input.sold_out !== 'boolean') throw new AdminError('Nothing to change.');
  const fields = { sold_out: input.sold_out };
  const rows = await supabase<Row[]>(`/rest/v1/products?${where}&select=${COLUMNS}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: fields,
  });
  if (rows.length === 0) throw new AdminError('Those products were not found. They may have been deleted.');
  tellSites();
  return { products: rows.map(toProduct) };
}

/**
 * "Price for all": one price and/or one sale for every product in a section
 * (hidden ones too), e.g. all "Gold Concave Links". Each product can still be
 * changed on its own afterwards.
 */
export async function setSectionPrice(section: unknown, input: Record<string, unknown>) {
  const name = str(section, 'section');
  return setPrices(`section=eq.${encodeURIComponent(name)}`, input, 'That section was not found.');
}

/**
 * One price and/or one sale for every product the filter picks. An empty price
 * keeps each product's own; an empty sale price ends their sale. Products whose
 * price isn't above the sale price get no sale.
 */
async function setPrices(filter: string, input: Record<string, unknown>, notFound: string) {
  const keepPrice = input.price_aed === '' || input.price_aed == null;
  const price = keepPrice ? {} : cleanFields({ price_aed: input.price_aed }, true);
  const sale = cleanSale(input);
  if (keepPrice && !('sale_price_aed' in sale)) throw new AdminError('Nothing to change.');
  checkSaleBelowPrice({ ...price, ...sale });
  const where = `/rest/v1/products?${filter}`;
  const patch = (filter: string, body: Record<string, unknown>) =>
    supabase<Row[]>(`${where}${filter}&select=${COLUMNS}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body });

  let rows = keepPrice ? [] : await patch('', price);
  if (typeof sale.sale_price_aed === 'number') {
    // The sale where the price is above it; none where it isn't
    rows = [...await patch(`&price_aed=gt.${sale.sale_price_aed}`, sale), ...await patch(`&price_aed=lte.${sale.sale_price_aed}`, { sale_price_aed: null, sale_starts_at: null, sale_ends_at: null })];
  } else if ('sale_price_aed' in sale) {
    rows = await patch('', sale);
  }
  if (rows.length === 0) throw new AdminError(notFound);
  tellSites();
  return { products: rows.map(toProduct) };
}

/**
 * Deletes a product for good. Its pictures stay in storage, so past orders
 * (My Orders, order emails) still show them; orders keep their own copy of
 * the name and price.
 */
export async function deleteProduct(id: unknown) {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) throw new AdminError('That product was not found.');
  const rows = await supabase<{ name: string }[]>(`/rest/v1/products?id=eq.${id}&select=name`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  });
  if (rows.length === 0) throw new AdminError('That product was not found. It may already be deleted.');
  tellSites();
  return { deleted: rows[0].name };
}
