import { adminRoute, bodyOf } from '@/lib/admin';
import { setSectionPrice } from '@/lib/adminProducts';

/**
 * Sets the price and/or the sale of every product in a section, hidden ones too:
 * { section, price_aed?, sale_price_aed?, sale_from?, sale_until? } (see setSectionPrice).
 */
export const POST = adminRoute(async (request) => {
  const { section, ...fields } = await bodyOf(request);
  return setSectionPrice(section, fields);
});
