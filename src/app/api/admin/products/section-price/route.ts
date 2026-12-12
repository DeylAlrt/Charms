import { adminRoute, bodyOf } from '@/lib/admin';
import { setSectionPrice } from '@/lib/adminProducts';

/** Sets the price of every product in a section, hidden ones too: { section, price_aed }. */
export const POST = adminRoute(async (request) => {
  const { section, price_aed } = await bodyOf(request);
  return setSectionPrice(section, price_aed);
});
