import { adminRoute, bodyOf } from '@/lib/admin';
import { addProduct, deleteProduct, listProducts, updateProduct } from '@/lib/adminProducts';

// Making the pictures can take a few seconds
export const maxDuration = 60;

/** Every product, hidden ones included. */
export const GET = adminRoute(async () => ({ products: await listProducts() }));

/** Adds a product: { name, section, category, builder_category, kind, metal, price_aed, original }. */
export const POST = adminRoute(async (request) => addProduct(await bodyOf(request)));

/** Changes a product: { id, ...the fields to change, original? (a new photo) }. */
export const PATCH = adminRoute(async (request) => {
  const { id, ...fields } = await bodyOf(request);
  return updateProduct(id, fields);
});

/** Deletes a product for good: { id }. */
export const DELETE = adminRoute(async (request) => deleteProduct((await bodyOf(request)).id));
