import { getCatalogueEntry } from '@/components/charmCatalogue';
import { getDeliveryOption } from '@/components/charmEditor/orderOptions';
import { isTwinChain } from '@/components/charmEditor/twinChains';
import { BRACELET_SIZES } from '@/components/charmEditor/braceletSizes';
import { WATCH_LINKS, getWatch } from '@/components/charmEditor/watches';
import { workOutBundle, type Bundle } from './linkBundle';
import { isSpotifySection } from './spotifyCharm';
import { checkMinSpend, type Discount } from './orderStore';

/**
 * Builder order pricing, on the server. It never trusts a total sent from the
 * browser - it recomputes it here from the catalogue prices, delivery option,
 * bundle offer (linkBundle.ts) and promo code, so an edited request can't
 * change what Ziina charges.
 */

/** The bracelet sizes the builder offers, in links. */
const SLOT_COUNTS: number[] = Object.values(BRACELET_SIZES);

export type PricedOrder = {
  subtotal: number;      // charms, after the bundle offer and any promo discount
  discount: number;      // the promo code's
  bundle: Bundle;        // free Classic links (by file), already taken off
  deliveryFee: number;
  total: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * `slots` is the image path of every link on the bracelet, in order -
 * empty spots are sent as the plain link in the chosen colour, which is
 * how they're made (and priced).
 * `discount` is a promo code already checked with Supabase; its minimum spend is checked here.
 * Throws an Error with a customer-readable message if anything is invalid
 * (a DiscountInvalidError if the code's minimum spend isn't reached).
 */
export function priceOrder(params: { slots: unknown; deliveryOptionId: unknown; discount?: Discount | null }): PricedOrder {
  const { slots, deliveryOptionId, discount: promo = null } = params;

  if (!Array.isArray(slots) || !SLOT_COUNTS.includes(slots.length)) {
    throw new Error('Invalid bracelet size.');
  }

  // A twin chain and a Spotify charm cover 2 spots and a watch WATCH_LINKS
  // spots, each sold as one item: every spot they cover counts its share of
  // the price. (A Spotify charm counts once for the bundle offer.)
  let charmsTotal = 0;
  const twinSpots = new Map<string, number>();
  const songSpots = new Map<string, { group: string; price: number; spots: number }>();
  const watchSpotsByFile = new Map<string, number>();
  const linkCount = new Map<string, { group: string; price: number; qty: number }>();   // single links, for the bundle offer
  for (const file of slots) {
    const entry = typeof file === 'string' ? getCatalogueEntry(file) : undefined;
    const watch = typeof file === 'string' ? getWatch(file) : undefined;
    if (entry) {
      if (entry.soldOut) throw new Error(`"${entry.displayName}" is sold out. Please swap it for another charm.`);
      if (isTwinChain(entry.file)) {
        twinSpots.set(entry.file, (twinSpots.get(entry.file) ?? 0) + 1);
        charmsTotal += entry.price / 2;
      } else if (isSpotifySection(entry.category)) {
        const seen = songSpots.get(entry.file);
        if (seen) seen.spots += 1;
        else songSpots.set(entry.file, { group: entry.category, price: entry.price, spots: 1 });
        charmsTotal += entry.price / 2;
      } else {
        charmsTotal += entry.price;
        const seen = linkCount.get(entry.file);
        if (seen) seen.qty += 1;
        else linkCount.set(entry.file, { group: entry.category, price: entry.price, qty: 1 });
      }
    } else if (watch) {
      if (watch.soldOut) throw new Error(`The "${watch.name}" is sold out. Please choose another watch.`);
      watchSpotsByFile.set(watch.file, (watchSpotsByFile.get(watch.file) ?? 0) + 1);
      charmsTotal += watch.price / WATCH_LINKS;
    } else {
      throw new Error('One of the charms is no longer available. Please refresh the page.');
    }
  }
  if ([...twinSpots.values()].some(count => count % 2 !== 0)) {
    throw new Error('A twin chain is missing one of its halves. Please refresh the page.');
  }
  if ([...songSpots.values()].some(s => s.spots % 2 !== 0)) {
    throw new Error('A Spotify charm is missing one of its halves. Please refresh the page.');
  }
  songSpots.forEach(({ group, price, spots }, file) => linkCount.set(file, { group, price, qty: spots / 2 }));
  if (watchSpotsByFile.size > 1 || [...watchSpotsByFile.values()].some(count => count !== WATCH_LINKS)) {
    throw new Error('Something is wrong with the watch on this bracelet. Please refresh the page.');
  }

  const delivery = typeof deliveryOptionId === 'string' ? getDeliveryOption(deliveryOptionId) : undefined;
  if (!delivery) throw new Error('Please choose a delivery option.');

  const bundle = workOutBundle([...linkCount].map(([key, l]) => ({ key, ...l })));
  const itemsTotal = round2(charmsTotal - bundle.saving);
  checkMinSpend(promo, itemsTotal);

  const discount = round2(itemsTotal * (promo?.percent ?? 0));
  const subtotal = round2(itemsTotal - discount);
  const deliveryFee = delivery.fee;

  return { subtotal, discount, bundle, deliveryFee, total: round2(subtotal + deliveryFee) };
}
