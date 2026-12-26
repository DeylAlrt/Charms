import { getCatalogueEntry } from '@/components/charmCatalogue';
import { baseColorOptions, charmImageUrl, plainCharmFile, type BaseColor } from '@/components/charmEditorUtils';
import { describeDelivery, getDeliveryOption, DELIVERY_DATE_TEXT } from '@/components/charmEditor/orderOptions';
import { isTwinChain } from '@/components/charmEditor/twinChains';
import { WATCH_LINKS, getWatch } from '@/components/charmEditor/watches';
import { checkContactDetails, text } from './antiSpam';
import { priceOrder, type PricedOrder } from './orderPricing';
import { photoKindOf, readCharmPhoto, type CharmPhoto } from './photoCharms';
import { isSpotifySection, readSpotifyChoice, spotifyCodeUrl, spotifyLink, spotifyText, type SpotifyChoice } from './spotifyCharm';
import type { Discount, NewOrder } from './orderStore';

/**
 * A charm builder order, worked out entirely on the server from the bracelet
 * the customer sent (`slots`: the picture of every link, in order). The price,
 * the charm list and the pictures in the email all come from
 * the catalogue here (the saved order too), so an edited request can't make them disagree with
 * what's actually being paid for.
 */

/** One product on the bracelet, as charged. */
export type BraceletLine = { file: string; name: string; category: string; qty: number; unit_price_aed: number };

/** A customer's photo in the photo charm at spot `slot` (0 = the first). */
export type SlotPhoto = { slot: number; file: string; name: string } & CharmPhoto;

/** The song in the Spotify charm whose left half is at spot `slot` (its right half is the next spot). */
export type SlotSong = { slot: number; file: string; name: string; link: string } & SpotifyChoice;

export type BraceletOrder = {
  customer: { name: string; phone: string; email: string; notes: string };
  deliveryText: string;
  sizeText: string;
  baseColor: BaseColor;
  promoCode: string;
  priced: PricedOrder;
  deliveryOptionId: string;
  address: string;
  /** Each product once with its quantity (a twin chain / watch counts as 1). */
  lines: BraceletLine[];
  /** "[1] Silver Plain Charm", … one per spot. */
  layout: string[];
  /** The photos in the photo charms (check they were uploaded: photoUploads.ts). */
  photos: SlotPhoto[];
  /** The songs in the Spotify charms. */
  songs: SlotSong[];
  /** charm_1_url … charm_22_name and text_layout, for the EmailJS order template. */
  slotFields: Record<string, string>;
};

const MAX_EMAIL_SLOTS = 22;

/** Reads and checks an order from the builder's checkout. Throws an Error with a customer-readable message. */
export function readBraceletOrder(body: Record<string, unknown>, discount: Discount | null = null): BraceletOrder {
  const name = text(body.customerName, 100);
  const phone = text(body.phone, 30);
  const email = text(body.email, 254);
  const problem = checkContactDetails(email, phone, name);
  if (problem) throw new Error(problem);

  const baseColor = baseColorOptions.find(c => c === body.baseColor);
  if (!baseColor) throw new Error('Please choose a bracelet colour.');

  const delivery = typeof body.deliveryOptionId === 'string' ? getDeliveryOption(body.deliveryOptionId) : undefined;
  if (!delivery) throw new Error('Please choose how you want to get your order.');
  const address = text(body.address, 300);
  if (delivery.needsAddress && !address) throw new Error('Please type your home address.');

  const priced = priceOrder({ slots: body.slots, deliveryOptionId: delivery.id, discount });
  const slots = body.slots as string[];

  // Every photo charm comes with the customer's photo: body.photos = { "<spot index>": { path, crop } }
  const sentPhotos = body.photos && typeof body.photos === 'object' ? body.photos as Record<string, unknown> : {};
  const photos: SlotPhoto[] = [];
  slots.forEach((file, slot) => {
    const entry = getCatalogueEntry(file);
    if (!entry || !photoKindOf(entry.category)) return;
    const photo = readCharmPhoto(sentPhotos[String(slot)]);
    if (!photo) throw new Error(`The photo for the "${entry.displayName}" in spot ${slot + 1} is missing. Please tap it and add your photo again.`);
    photos.push({ slot, file, name: entry.displayName, ...photo });
  });
  const photoAt = new Map(photos.map(p => [p.slot, p]));

  // Every Spotify charm takes two spots side by side and comes with its song:
  // body.spotify = { "<its left spot>": { track, song, artist, colour, ink } }
  const sentSongs = body.spotify && typeof body.spotify === 'object' ? body.spotify as Record<string, unknown> : {};
  const songs: SlotSong[] = [];
  for (let slot = 0; slot < slots.length; slot++) {
    const entry = getCatalogueEntry(slots[slot]);
    if (!entry || !isSpotifySection(entry.category)) continue;
    if (slots[slot + 1] !== slots[slot]) throw new Error(`The "${entry.displayName}" in spot ${slot + 1} is missing its other half. Please refresh the page.`);
    const choice = readSpotifyChoice(sentSongs[String(slot)], entry.displayName);
    songs.push({ slot, file: entry.file, name: entry.displayName, ...choice, link: spotifyLink(choice) });
    slot++;   // its right half
  }
  const songAt = new Map(songs.flatMap(s => [[s.slot, s], [s.slot + 1, s]] as [number, SlotSong][]));

  const plainFile = plainCharmFile(baseColor);
  // A picture's full address for the email
  const pictureUrl = charmImageUrl;
  const twinSeen = new Map<string, number>();
  const watchSeen = new Map<string, number>();
  const slotFields: Record<string, string> = {};
  const layout: string[] = [];

  for (let i = 0; i < MAX_EMAIL_SLOTS; i++) {
    const file = slots[i];
    if (file === undefined) {
      slotFields[`charm_${i + 1}_url`] = pictureUrl(plainFile);
      slotFields[`charm_${i + 1}_name`] = 'Empty';
      continue;
    }
    const entry = getCatalogueEntry(file);
    const watch = getWatch(file);
    let label: string;
    if (file === plainFile) {
      label = `${baseColor} Plain`;
    } else if (entry && isTwinChain(entry.file)) {
      const n = (twinSeen.get(file) ?? 0) + 1;
      twinSeen.set(file, n);
      const base = `${entry.displayName} (${entry.category})`;
      label = `${base} (twin chain, half ${n % 2 === 1 ? 1 : 2} of 2)`;
    } else if (songAt.has(i)) {
      const song = songAt.get(i)!;
      label = `${entry!.displayName} (Spotify charm, ${song.slot === i ? 'left' : 'right'} half: ${spotifyText(song)})`;
    } else if (watch) {
      const n = (watchSeen.get(file) ?? 0) + 1;
      watchSeen.set(file, n);
      label = `${watch.name} (watch, part ${n} of ${WATCH_LINKS})`;
    } else {
      label = `${entry!.displayName} (${entry!.category})`;
    }
    if (photoAt.has(i)) label += ' + photo';
    // A Spotify charm's left spot shows the song's code in the email
    slotFields[`charm_${i + 1}_url`] = songAt.get(i)?.slot === i ? spotifyCodeUrl(songAt.get(i)!) : pictureUrl(file);
    slotFields[`charm_${i + 1}_name`] = label;
    layout.push(file === plainFile ? `[${i + 1}] ${baseColor} Plain Charm` : `[${i + 1}] ${label}`);
  }
  slotFields.text_layout = layout.join('\n');

  const watch = [...watchSeen.keys()].map(getWatch)[0];
  const sizeText = watch ? `${slots.length} links incl. ${watch.name} (takes ${WATCH_LINKS})` : `${slots.length} charms`;

  // One line per product: a twin chain covers 2 spots and a watch WATCH_LINKS, each sold as one
  // (a Spotify charm is a line of its own, with its song)
  const spotsByFile = new Map<string, number>();
  slots.forEach((file, i) => { if (!songAt.has(i)) spotsByFile.set(file, (spotsByFile.get(file) ?? 0) + 1); });
  const songLines: BraceletLine[] = songs.map(s => {
    const entry = getCatalogueEntry(s.file)!;
    return { file: s.file, name: `${entry.displayName} (${spotifyText(s)})`, category: entry.category, qty: 1, unit_price_aed: entry.price };
  });
  // Free Classic links from the bundle offer get their own line at 0 AED
  const lines: BraceletLine[] = [...spotsByFile].flatMap(([file, spots]): BraceletLine[] => {
    const entry = getCatalogueEntry(file);
    const w = getWatch(file);
    if (w) return [{ file, name: w.name, category: 'Watch', qty: spots / WATCH_LINKS, unit_price_aed: w.price }];
    const twin = isTwinChain(file);
    const name = file === plainFile ? `${baseColor} Plain` : entry!.displayName;
    const qty = twin ? spots / 2 : spots;
    const free = priced.bundle.freeQty.get(file) ?? 0;
    return [
      ...(qty > free ? [{ file, name, category: entry!.category, qty: qty - free, unit_price_aed: entry!.price }] : []),
      ...(free > 0 ? [{ file, name: `${name} (free with the bundle offer)`, category: entry!.category, qty: free, unit_price_aed: 0 }] : []),
    ];
  }).concat(songLines);

  return {
    customer: { name, phone, email, notes: text(body.notes, 1000) },
    deliveryOptionId: delivery.id,
    address,
    deliveryText: describeDelivery(delivery, address),
    sizeText,
    baseColor,
    promoCode: discount?.code ?? '',
    priced,
    lines,
    layout,
    photos,
    songs,
    slotFields,
  };
}

/** "Bundle offer: 8 free Classic charms (saved 28.00 AED)" for the order email, or '' without it. */
export function bundleNote(priced: PricedOrder): string {
  const { freeUsed, saving } = priced.bundle;
  return freeUsed > 0 ? `Bundle offer: ${freeUsed} free Classic charm${freeUsed === 1 ? '' : 's'} (saved ${saving.toFixed(2)} AED)` : '';
}

/**
 * "With 2 photos." or '' without any. The customer gets the same email, so it
 * only says there are photos (the shop downloads them in the admin panel, Orders).
 */
function photosNote(order: BraceletOrder): string {
  const n = order.photos.length;
  return n ? `With ${n === 1 ? 'a photo' : `${n} photos`}.` : '';
}

/**
 * The songs for the Spotify charms, for the order email: the song, where it
 * is, and the links the shop needs to make it (the code picture in its colour).
 */
function songsNote(order: BraceletOrder): string {
  return order.songs.map(s => `Spotify charm (spots ${s.slot + 1}-${s.slot + 2}): ${spotifyText(s)} · colour ${s.colour}\n  Song: ${s.link}\n  Spotify code: ${spotifyCodeUrl(s)}`).join('\n');
}

/** The EmailJS order email for a builder order. */
export function braceletEmailParams(order: BraceletOrder, payment: string): Record<string, string> {
  const { customer, priced } = order;
  return {
    to_email: 'sales.navilleracharms@gmail.com',
    customer_name: customer.name,
    phone: customer.phone,
    customer_email: customer.email,
    pickup_time: '',
    meetup_place: order.deliveryText,
    delivery_date: DELIVERY_DATE_TEXT,
    payment_method: payment,
    // Payment is repeated in the notes so it shows even in a template without {{payment_method}}.
    notes: [`Payment: ${payment}`, bundleNote(priced), photosNote(order), songsNote(order), customer.notes].filter(Boolean).join('\n'),
    bracelet_size: order.sizeText,
    base_color: order.baseColor,
    // Items after the free bundle links, before the promo code
    subtotal: (priced.subtotal + priced.discount).toFixed(2),
    promo_code: order.promoCode || 'None',
    discount: priced.discount.toFixed(2),
    delivery_fee: priced.deliveryFee.toFixed(2),
    total: priced.total.toFixed(2),
    ...order.slotFields,
  };
}

/** The order as saved in Supabase. */
export function braceletRecord(
  order: BraceletOrder,
  payment: { method: 'ziina' | 'cod' | 'bank'; label: string },
  ziinaPaymentId?: string,
): { record: NewOrder } {
  const { customer, priced } = order;
  return {
    record: {
      source: 'builder',
      status: payment.method === 'ziina' ? 'awaiting_payment' : 'pending',
      payment_method: payment.method,
      ziina_payment_id: ziinaPaymentId,
      customer_name: customer.name,
      email: customer.email,
      phone: customer.phone,
      address: order.address || undefined,
      delivery_option: order.deliveryOptionId,
      delivery_text: order.deliveryText,
      bracelet_size: order.sizeText,
      base_color: order.baseColor,
      items: { charms: order.lines, layout: order.layout, ...(order.photos.length ? { photos: order.photos } : {}), ...(order.songs.length ? { songs: order.songs } : {}) },
      discount_code: order.promoCode || undefined,
      subtotal_aed: Math.round((priced.subtotal + priced.discount) * 100) / 100,
      discount_aed: priced.discount,
      delivery_fee_aed: priced.deliveryFee,
      total_aed: priced.total,
      notes: customer.notes || undefined,
      email_template: 'builder',
      email_params: braceletEmailParams(order, payment.label),
    },
  };
}
