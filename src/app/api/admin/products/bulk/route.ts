import { adminRoute, bodyOf } from '@/lib/admin';
import { setManyProducts } from '@/lib/adminProducts';

/**
 * Changes several products at once: { ids, sold_out }, or
 * { ids, price_aed?, sale_price_aed?, sale_from?, sale_until? } (see setManyProducts).
 */
export const POST = adminRoute(async (request) => {
  const { ids, ...fields } = await bodyOf(request);
  return setManyProducts(ids, fields);
});
