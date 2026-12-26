import { describeDelivery, getDeliveryOption, DELIVERY_DATE_TEXT } from '@/components/charmEditor/orderOptions';
import { thumbUrl } from '@/components/charmEditor/stripImages';
import { checkContactDetails, text } from './antiSpam';
import { getSiteItem } from './siteCatalogue';
import { workOutBundle } from './linkBundle';
import { photoKindOf, readCharmPhoto, type CharmPhoto } from './photoCharms';
import { checkMinSpend, type Discount, type NewOrder } from './orderStore';
import { BRACELET_SIZES, BRACELET_SIZE_INFO, type BraceletSize } from '@/components/charmEditor/braceletSizes';
import { necklacePicture, necklaceText, readNecklaceChoice, type NecklaceChoice } from './necklace';
import { isSpotifySection, readSpotifyChoice, spotifyCodeUrl, spotifyLink, spotifyText, type SpotifyChoice } from './spotifyCharm';

/**
 * A main site cart order (navilleracharms.com, Js_Folder/cart.js),
 * priced and described on the server from the products in Supabase - the browser's
 * prices, totals and item names are never used.
 */

/** Any page may call the main site's order routes (the live site, a local preview, a file opened from disk). */
export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

/** A small copy of the photo for the email. */
const IMAGE_URL = thumbUrl;

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * `free`: a Classic link given free by the bundle offer (priced 0). `photo`: the customer's photo, for a photo charm.
 * `size`: the size of a pre-made bracelet (the same price in every size).
 * `necklace`: a necklace's chain, flower and letter (the same price for each).
 * `spotify`: a Spotify charm's song (spotifyCharm.ts).
 */
type PricedLine = { label: string; section: string; file: string; price: number; qty: number; free?: boolean; photo?: CharmPhoto; size?: BraceletSize; necklace?: NecklaceChoice; spotify?: SpotifyChoice };

/** "Medium, 18 links" */
const sizeText = (size: BraceletSize) => `${BRACELET_SIZE_INFO[size].label}, ${BRACELET_SIZES[size]} links`;

/** A pre-made bracelet's size as the cart sent it, or undefined. */
const readSize = (value: unknown): BraceletSize | undefined =>
  typeof value === 'string' && Object.hasOwn(BRACELET_SIZES, value) ? (value as BraceletSize) : undefined;

export type ShopOrder = {
  customer: { name: string; phone: string; email: string; notes: string };
  lines: PricedLine[];
  /** The customers' photos in the photo charms (check they were uploaded: photoUploads.ts). */
  photos: CharmPhoto[];
  deliveryOptionId: string;
  address: string;
  meetupPlace: string;
  code: string;
  itemsTotal: number;      // after the free bundle links, before the promo code
  bundleFree: number;      // how many links the bundle offer made free
  bundleSaving: number;
  discount: number;
  deliveryFee: number;
  total: number;
};

/** Reads and prices the cart. Throws an Error with a customer-readable message. */
export function readShopOrder(body: Record<string, unknown>, promo: Discount | null = null): ShopOrder {
  const name = text(body.name, 100);
  const phone = text(body.phone, 30);
  const email = text(body.email, 254);
  const problem = checkContactDetails(email, phone, name);
  if (problem) throw new Error(problem);

  const items = body.items;
  if (!Array.isArray(items) || items.length === 0 || items.length > 100) throw new Error('Your cart is empty.');

  const cartLines: (PricedLine & { group?: string | null })[] = [];
  for (const it of items) {
    const entry = getSiteItem(`${it?.subcollection}::${it?.file}`);
    const qty = Number(it?.qty);
    if (!entry) throw new Error('Something in your cart is no longer available. Please remove it and try again.');
    if (entry.soldOut) throw new Error(`"${entry.label}" is sold out. Please remove it from your cart.`);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) throw new Error('Please check the quantities in your cart.');
    // A photo charm comes with the customer's photo (each photo is its own cart line)
    let photo: CharmPhoto | undefined;
    if (photoKindOf(entry.group)) {
      photo = readCharmPhoto(it?.photo) ?? undefined;
      if (!photo) throw new Error(`The photo for your "${entry.label}" is missing. Please remove it from your cart and add it again.`);
    }
    // A pre-made bracelet comes in a size (each size is its own cart line)
    let size: BraceletSize | undefined;
    if (entry.category === 'bracelets') {
      size = readSize(it?.size);
      if (!size) throw new Error(`Please choose a size for your "${entry.label}": remove it from your cart and add it again.`);
    }
    // A necklace comes with a chain, flower and letter, each of which can be sold out (each combination is its own cart line)
    const necklace = entry.category === 'necklaces' ? readNecklaceChoice(it?.necklace, entry.label, entry.soldOutOptions) : undefined;
    // A Spotify charm comes with its song (each song is its own cart line)
    const spotify = isSpotifySection(entry.section) ? readSpotifyChoice(it?.spotify, entry.label) : undefined;
    cartLines.push({ ...entry, qty, photo, size, necklace, spotify });
  }

  // Bundle offer (linkBundle.ts): free Classic links get their own line at 0 AED
  const keyOf = (l: PricedLine) => `${l.section}::${l.file}${l.size ? `::${l.size}` : ''}${l.necklace ? `::${l.necklace.chain}-${l.necklace.flower}-${l.necklace.letter}` : ''}${l.spotify ? `::spotify:${l.spotify.track}` : ''}`;
  // (a Spotify charm goes by its section until it has a builder category)
  const bundle = workOutBundle(cartLines.map(l => ({ key: keyOf(l), group: l.group ?? (isSpotifySection(l.section) ? l.section : null), price: l.price, qty: l.qty })));
  const lines: PricedLine[] = cartLines.flatMap(({ label, section, file, price, qty, photo, size, necklace, spotify }) => {
    const l = { label, section, file, price, qty, ...(photo ? { photo } : {}), ...(size ? { size } : {}), ...(necklace ? { necklace } : {}), ...(spotify ? { spotify } : {}) };
    const free = bundle.freeQty.get(keyOf(l)) ?? 0;
    return [
      ...(qty > free ? [{ ...l, qty: qty - free }] : []),
      ...(free > 0 ? [{ ...l, qty: free, price: 0, free: true }] : []),
    ];
  });

  const delivery = typeof body.deliveryOptionId === 'string' ? getDeliveryOption(body.deliveryOptionId) : undefined;
  if (!delivery) throw new Error('Please choose how you want to get your order.');
  const address = text(body.address, 300);
  if (delivery.needsAddress && !address) throw new Error('Please type your home address.');

  const code = promo?.code ?? '';
  const percent = promo?.percent ?? 0;

  const itemsTotal = round2(lines.reduce((sum, l) => sum + l.price * l.qty, 0));
  checkMinSpend(promo, itemsTotal);
  const discount = round2(itemsTotal * percent);
  return {
    customer: { name, phone, email, notes: text(body.notes, 1000) },
    lines,
    photos: lines.flatMap(l => (l.photo ? [l.photo] : [])),
    deliveryOptionId: delivery.id,
    address,
    meetupPlace: describeDelivery(delivery, address),
    code: percent ? code : '',
    itemsTotal,
    bundleFree: bundle.freeUsed,
    bundleSaving: bundle.saving,
    discount,
    deliveryFee: delivery.fee,
    total: round2(itemsTotal - discount + delivery.fee),
  };
}

/** Same layout as the main site's order email used to have (cart.js → buildOrderItemsHtml). */
function buildItemsHtml(order: ShopOrder): string {
  const cards = order.lines.map(l => `
    <tr><td style="padding:0 0 10px;">
      <table style="width:100%; border-collapse:collapse; background:#f7f9fc; border-radius:12px; overflow:hidden;">
        <tr>
          <td style="width:72px; padding:12px;"><img src="${l.necklace ? necklacePicture(l.necklace) : l.spotify ? spotifyCodeUrl(l.spotify) : IMAGE_URL(l.file)}" alt="${escapeHtml(l.label)}" width="60" height="60" style="width:60px;height:60px;object-fit:contain;border-radius:8px;background:#ffffff;display:block;"></td>
          <td style="padding:12px 12px 12px 0; font-family:Arial,sans-serif; color:#1a2a44;">
            <div style="font-size:16px; font-weight:bold;">${escapeHtml(l.label)}</div>
            <div style="font-size:12px; color:#6b7a90; margin-top:2px;">${escapeHtml(l.section)}${l.free ? ' &middot; <span style="color:#2e7d4f; font-weight:bold;">FREE with the bundle offer</span>' : ''}</div>
            ${l.size ? `<div style="font-size:13px; color:#1a2a44; font-weight:bold; margin-top:4px;">Size: ${escapeHtml(BRACELET_SIZE_INFO[l.size].label)} &middot; ${BRACELET_SIZES[l.size]} links &middot; wrist ${escapeHtml(BRACELET_SIZE_INFO[l.size].wrist)}</div>` : ''}
            ${l.necklace ? `<div style="font-size:13px; color:#1a2a44; font-weight:bold; margin-top:4px;">${escapeHtml(necklaceText(l.necklace).replace(/, /g, ' · '))}</div>` : ''}
            ${l.photo ? '<div style="font-size:12px; color:#2d79ba; font-weight:bold; margin-top:2px;">With a photo</div>' : ''}
            ${l.spotify ? `<div style="font-size:13px; color:#1a2a44; font-weight:bold; margin-top:4px;">Song: ${escapeHtml(spotifyText(l.spotify))}</div>
            <div style="font-size:12px; margin-top:2px;"><a href="${spotifyLink(l.spotify)}" style="color:#2d79ba;">Open the song</a> &middot; <a href="${spotifyCodeUrl(l.spotify)}" style="color:#2d79ba;">Spotify code picture</a> &middot; colour ${l.spotify.colour}</div>` : ''}
            <div style="font-size:13px; margin-top:6px;">Qty: ${l.qty} &middot; ${l.free ? 'free' : `${l.price.toFixed(2)} AED each`}</div>
          </td>
          <td style="padding:12px; font-family:Arial,sans-serif; font-size:15px; font-weight:bold; color:${l.free ? '#2e7d4f' : '#1a2a44'}; text-align:right; white-space:nowrap; vertical-align:middle;">${(l.price * l.qty).toFixed(2)} AED</td>
        </tr>
      </table>
    </td></tr>`).join('');
  const bundleRow = order.bundleFree > 0 ? `
    <tr><td style="padding:0 0 10px;">
      <table style="width:100%; border-collapse:collapse; background:#e9f7ee; border-radius:12px; overflow:hidden;">
        <tr>
          <td style="padding:12px; font-family:Arial,sans-serif; color:#2e7d4f;"><div style="font-size:15px; font-weight:bold;">Bundle offer: ${order.bundleFree} free Classic charm${order.bundleFree === 1 ? '' : 's'}</div></td>
          <td style="padding:12px; font-family:Arial,sans-serif; font-size:15px; font-weight:bold; color:#2e7d4f; text-align:right; white-space:nowrap;">saved ${order.bundleSaving.toFixed(2)} AED</td>
        </tr>
      </table>
    </td></tr>` : '';
  const discountRow = order.discount > 0 ? `
    <tr><td style="padding:0 0 10px;">
      <table style="width:100%; border-collapse:collapse; background:#e9f7ee; border-radius:12px; overflow:hidden;">
        <tr>
          <td style="padding:12px; font-family:Arial,sans-serif; color:#2e7d4f;"><div style="font-size:15px; font-weight:bold;">Promo code applied: ${escapeHtml(order.code)}</div></td>
          <td style="padding:12px; font-family:Arial,sans-serif; font-size:15px; font-weight:bold; color:#2e7d4f; text-align:right; white-space:nowrap;">-${order.discount.toFixed(2)} AED</td>
        </tr>
      </table>
    </td></tr>` : '';
  return `<table style="width:100%; border-collapse:collapse;">${cards}${bundleRow}${discountRow}</table>`;
}

/** The main site's EmailJS order email. */
export function shopEmailParams(order: ShopOrder, payment: string): Record<string, string> {
  const { customer } = order;
  return {
    to_email: 'sales.navilleracharms@gmail.com',
    customer_name: customer.name,
    phone: customer.phone,
    customer_email: customer.email,
    pickup_time: '',
    meetup_place: order.meetupPlace,
    delivery_date: DELIVERY_DATE_TEXT,
    payment_method: payment,
    subtotal: order.itemsTotal.toFixed(2),
    promo_code: order.code || 'None',
    discount: order.discount.toFixed(2),
    delivery_fee: order.deliveryFee.toFixed(2),
    total: order.total.toFixed(2),
    // Payment is repeated in the notes so it shows even in a template without {{payment_method}}.
    notes: customer.notes ? `Payment: ${payment}\n${customer.notes}` : `Payment: ${payment}`,
    items_html: buildItemsHtml(order),
  };
}

/** The order as saved in Supabase. */
export function shopRecord(
  order: ShopOrder,
  payment: { method: 'ziina' | 'cod' | 'bank'; label: string },
  ziinaPaymentId?: string,
): { record: NewOrder } {
  const { customer } = order;
  return {
    record: {
      source: 'shop',
      status: payment.method === 'ziina' ? 'awaiting_payment' : 'pending',
      payment_method: payment.method,
      ziina_payment_id: ziinaPaymentId,
      customer_name: customer.name,
      email: customer.email,
      phone: customer.phone,
      address: order.address || undefined,
      delivery_option: order.deliveryOptionId,
      delivery_text: order.meetupPlace,
      items: order.lines.map(l => ({
        // The size (or the necklace's choices, or the song) is in the name, so the admin panel and the customer's pages show it as it is
        name: l.free ? `${l.label} (free with the bundle offer)` : l.size ? `${l.label} (${sizeText(l.size)})` : l.necklace ? `${l.label} (${necklaceText(l.necklace)})` : l.spotify ? `${l.label} (${spotifyText(l.spotify)})` : l.label,
        section: l.section, file: l.file, qty: l.qty, unit_price_aed: l.price,
        ...(l.photo ? { photo: l.photo } : {}),
        ...(l.size ? { size: l.size } : {}),
        ...(l.necklace ? { necklace: l.necklace } : {}),
        ...(l.spotify ? { spotify: { ...l.spotify, link: spotifyLink(l.spotify) } } : {}),
      })),
      discount_code: order.code || undefined,
      subtotal_aed: order.itemsTotal,
      discount_aed: order.discount,
      delivery_fee_aed: order.deliveryFee,
      total_aed: order.total,
      notes: customer.notes || undefined,
      email_template: 'site',
      email_params: shopEmailParams(order, payment.label),
    },
  };
}
