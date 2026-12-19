import { adminRoute, bodyOf } from '@/lib/admin';
import { setManyProducts } from '@/lib/adminProducts';

/** Marks several products sold out or in stock at once: { ids, sold_out }. */
export const POST = adminRoute(async (request) => {
  const { ids, ...fields } = await bodyOf(request);
  return setManyProducts(ids, fields);
});
