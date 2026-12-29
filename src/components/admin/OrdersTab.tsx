"use client";

import { askConfirm } from './ConfirmBox';
import { useEffect, useState } from 'react';
import { spotifyLink } from '@/lib/spotifyCharm';
import { thumbUrl } from '../charmEditor/stripImages';
import { api, Note, chip, money, ordersChanged, useCanEdit, whatsappLink } from './adminUi';
import CustomerPhoto, { type OrderPhoto } from './CustomerPhoto';
import SpotifySong, { type OrderSong } from './SpotifySong';

type Order = {
  id: string;
  order_number: number;
  created_at: string;
  source: 'builder' | 'shop';
  status: string;
  payment_method: 'ziina' | 'cod' | 'bank';
  customer_name: string;
  email: string;
  phone: string;
  address: string | null;
  delivery_text: string;
  bracelet_size: string | null;
  base_color: string | null;
  items: unknown;
  discount_code: string | null;
  subtotal_aed: number;
  discount_aed: number;
  delivery_fee_aed: number;
  total_aed: number;
  notes: string | null;
  email_sent_at: string | null;
  cancel_reason: string | null;
  cancelled_by: 'customer' | 'shop' | null;
};

// Card (Ziina) orders show up once Ziina confirms the payment, already Paid
const STATUSES: { id: string; label: string; color: string }[] = [
  { id: 'pending', label: 'To confirm', color: '#2d79ba' },
  { id: 'paid', label: 'Paid', color: '#2e7d4f' },
  { id: 'cancelled', label: 'Cancelled', color: '#d1293d' },
];
const statusOf = (id: string) => STATUSES.find(s => s.id === id) ?? { id, label: id, color: '#5a6b85' };

const PAYMENT: Record<string, string> = { ziina: 'Ziina (card)', cod: 'Cash on Delivery', bank: 'Bank Transfer' };
const PAYMENT_SHORT: Record<string, string> = { ziina: 'Ziina', cod: 'Cash on Delivery', bank: 'Bank Transfer' };

type RawPhoto = { path?: string; crop?: OrderPhoto['crop'] };
type RawSong = { track?: string; song?: string; artist?: string; colour?: string; ink?: string };
type RawLine = { name?: string; qty?: number; file?: string; unit_price_aed?: number; photo?: RawPhoto; spotify?: RawSong };
type RawItems = { charms?: RawLine[]; photos?: (RawPhoto & { slot?: number; name?: string })[]; songs?: (RawSong & { slot?: number; name?: string })[] } | RawLine[] | null;

/** The products in an order, whichever site it came from. */
function linesOf(order: Order) {
  const raw = order.items as RawItems;
  const list = Array.isArray(raw) ? raw : raw?.charms ?? [];
  return list.filter(l => l && l.name).map(l => ({ name: l.name!, qty: Number(l.qty) || 1, file: l.file, price: l.unit_price_aed }));
}

/** The customers' photos in an order's photo charms (main site: on the item; bracelet: by spot). */
function photosOf(order: Order): OrderPhoto[] {
  const raw = order.items as RawItems;
  const found = Array.isArray(raw)
    ? raw.map(l => ({ ...l.photo, name: l.name }))
    : (raw?.photos ?? []).map(p => ({ ...p, name: `${p.name ?? 'Photo charm'}, spot ${(p.slot ?? 0) + 1}` }));
  return found.flatMap(p => (typeof p.path === 'string' && p.crop ? [{ path: p.path, crop: p.crop, name: p.name }] : []));
}

/** The songs in an order's Spotify charms (main site: on the item; bracelet: by spot), with what's needed to make each one. */
function songsOf(order: Order): OrderSong[] {
  const raw = order.items as RawItems;
  const found = Array.isArray(raw)
    ? raw.map(l => ({ s: l.spotify, charm: String(l.name ?? '').replace(/\s*\(.*\)$/, ''), qty: Number(l.qty) || 1 }))
    : (raw?.songs ?? []).map(s => ({ s, charm: `${s.name ?? 'Spotify charm'}, spots ${(s.slot ?? 0) + 1}-${(s.slot ?? 0) + 2}`, qty: 1 }));
  return found.flatMap(({ s, charm, qty }) => {
    if (!s || typeof s.track !== 'string' || !/^[A-Za-z0-9]{22}$/.test(s.track)) return [];
    const colour = typeof s.colour === 'string' && /^#[0-9a-f]{6}$/i.test(s.colour) ? s.colour : '#1c2b4b';
    const track = s.track;
    return [{
      charm, qty,
      song: String(s.song ?? ''), artist: String(s.artist ?? ''), colour,
      link: spotifyLink({ track }),
      ink: s.ink === '#ffffff' || s.ink === '#000000' ? s.ink : '#ffffff',
      track,
    }];
  });
}

/** The message typed in the WhatsApp chat (with the customer's first name), ready to send. */
const greeting = (o: Order) => [
  `Hi ${o.customer_name.trim().split(/\s+/)[0]}!`,
  '',
  'Thank you so much for your order with Navillera Charm Studio! We’ve got it locked in and can’t wait for you to see your new charms.',
  '',
  '🛍️ Order Status: Received',
  '',
  '💌 We’ll keep you posted on the progress and notify you right here once it’s ready for delivery or collection.',
  '',
  'Thank you for supporting our small business and being part of the Navillera community every piece is a piece of you!',
  '',
  'With love,',
  'Navillera Charm Studio',
].join('\n');

const when = (iso: string) => new Date(iso).toLocaleString('en-AE', { timeZone: 'Asia/Dubai', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** How many orders the list loads at most (listOrders in src/lib/adminOrders.ts). */
const LIST_LIMIT = 300;

/** "1,234.50 AED". */
const total = (n: number) => `${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} AED`;

/** The orders by month (in the UAE), newest first, as the list comes. */
function byMonth(orders: Order[]) {
  const months: { key: string; label: string; orders: Order[] }[] = [];
  for (const o of orders) {
    const d = new Date(o.created_at);
    const key = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' }).slice(0, 7);
    if (months.at(-1)?.key !== key) months.push({ key, label: d.toLocaleDateString('en-GB', { timeZone: 'Asia/Dubai', month: 'long', year: 'numeric' }), orders: [] });
    months.at(-1)!.orders.push(o);
  }
  return months;
}

/** The latest orders, newest first, with their status to change. */
export default function OrdersTab() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; type: 'error' | 'ok' } | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const canEdit = useCanEdit();

  useEffect(() => {
    setOrders(null);
    api('GET', `/api/admin/orders${filter ? `?status=${filter}` : ''}`).then(d => {
      if (d.success) { setOrders(d.orders as Order[]); ordersChanged(); }
      else setNote({ text: d.error ?? 'Could not load the orders.', type: 'error' });
    });
  }, [filter]);

  // In the background, once a visit: delete customer photos that never ended up in an order
  useEffect(() => {
    if (!canEdit || sessionStorage.getItem('photos-tidied')) return;
    sessionStorage.setItem('photos-tidied', '1');
    api('POST', '/api/admin/photo').catch(() => {});
  }, [canEdit]);

  const setStatus = async (order: Order, status: string) => {
    if (status === 'cancelled' && !(await askConfirm({
      title: `Cancel order #${order.order_number}?`,
      text: 'This can’t be undone, and any promo code use is given back. The customer isn’t emailed, so let them know yourself.',
      yes: 'Cancel order', no: 'Keep it', danger: true,
    }))) return;
    setSaving(order.id);
    const d = await api('PATCH', '/api/admin/orders', { id: order.id, status });
    setSaving(null);
    if (d.success) {
      setOrders(list => list?.map(o => (o.id === order.id ? d.order as Order : o)) ?? null);
      ordersChanged();
      setNote({ text: `Order #${order.order_number} is now “${statusOf(status).label}”.`, type: 'ok' });
    } else setNote({ text: d.error ?? 'Could not change the status.', type: 'error' });
  };

  const remove = async (order: Order) => {
    const giveBack = order.status === 'cancelled' ? '' : ' It’s cancelled first, so its stock and any promo code use are given back.';
    if (!(await askConfirm({
      title: `Delete order #${order.order_number} (${order.customer_name})?`,
      text: `It’s removed for good, with any customer photos.${giveBack} The customer isn’t emailed.`,
      yes: 'Delete order', danger: true,
    }))) return;
    setSaving(order.id);
    const d = await api('DELETE', '/api/admin/orders', { id: order.id });
    setSaving(null);
    if (d.success) {
      setOrders(list => list?.filter(o => o.id !== order.id) ?? null);
      ordersChanged();
      setOpen(null);
      setNote({ text: `Order #${order.order_number} was deleted.`, type: 'ok' });
    } else setNote({ text: d.error ?? 'Could not delete the order.', type: 'error' });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setFilter('')} className={chip(filter === '')}>All</button>
        {STATUSES.map(s => <button key={s.id} onClick={() => setFilter(s.id)} className={chip(filter === s.id)}>{s.label}</button>)}
      </div>
      <Note note={note} />
      {!orders ? <p className="text-muted">Loading orders…</p> : orders.length === 0 ? <p className="text-muted">No orders here.</p> : byMonth(orders).map((m, mi, months) => (
        <section key={m.key} aria-label={m.label} className="space-y-2 [&+section]:pt-3">
          <MonthHeader
            label={m.label} orders={m.orders} countCancelled={filter === 'cancelled'}
            partial={orders.length >= LIST_LIMIT && mi === months.length - 1}
          />
        <ul className="space-y-2">
          {m.orders.map(o => {
            const s = statusOf(o.status);
            const isOpen = open === o.id;
            return (
              <li key={o.id} className="bg-white rounded-2xl border border-navy/10 shadow-[0_1px_3px_rgba(28,43,75,0.05)]">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                  <button onClick={() => setOpen(isOpen ? null : o.id)} className="flex-1 min-w-52 text-left" aria-expanded={isOpen}>
                    <p className="font-bold text-navy">#{o.order_number} · {o.customer_name}</p>
                    <p className="text-sm text-muted">
                      {when(o.created_at)} · {o.source === 'builder' ? 'Bracelet' : 'Shop'} · {PAYMENT[o.payment_method]}
                    </p>
                  </button>
                  <span className={`ml-auto text-base font-bold tabular-nums ${o.status === 'cancelled' ? 'text-muted line-through' : 'text-navy'}`}>
                    {total(Number(o.total_aed))}
                  </span>
                  <select
                    value={o.status} disabled={!canEdit || saving === o.id || o.status === 'cancelled'}
                    onChange={e => setStatus(o, e.target.value)}
                    aria-label={`Status of order #${o.order_number}`}
                    className="min-h-10 px-3 rounded-full border-2 font-semibold text-sm bg-white"
                    style={{ borderColor: s.color, color: s.color }}
                  >
                    {STATUSES.some(x => x.id === o.status) ? null : <option value={o.status}>{s.label}</option>}
                    {STATUSES.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
                  </select>
                </div>
                {isOpen && <OrderDetails order={o} deleting={saving === o.id} onDelete={canEdit ? () => remove(o) : null} />}
              </li>
            );
          })}
        </ul>
        </section>
      ))}
    </div>
  );
}

/** A month's line above its orders: the month, how many orders, their total (cancelled ones, crossed out, not counted unless only cancelled are shown), and that total by how it's paid. */
function MonthHeader({ label, orders, countCancelled, partial }: { label: string; orders: Order[]; countCancelled: boolean; partial: boolean }) {
  const counted = countCancelled ? orders : orders.filter(o => o.status !== 'cancelled');
  const sum = counted.reduce((n, o) => n + Number(o.total_aed), 0);
  // By how it's paid, and how much of it is still to confirm (not yet paid)
  const by = new Map<string, number>();
  for (const o of counted) by.set(o.payment_method, (by.get(o.payment_method) ?? 0) + Number(o.total_aed));
  const ways = [...by].sort((a, b) => b[1] - a[1]);
  const toConfirm = counted.filter(o => o.status === 'pending').reduce((n, o) => n + Number(o.total_aed), 0);
  return (
    <div className="admin-note-in flex flex-wrap items-center gap-x-3 gap-y-1">
      <h3 className="text-lg font-bold text-navy">{label}</h3>
      <span className="flex-1 min-w-8 h-0.5 rounded-full bg-navy/10" aria-hidden="true" />
      <p className="text-sm text-muted tabular-nums">
        {counted.length} order{counted.length === 1 ? '' : 's'}
        {' · '}<b className="text-base text-navy">{total(sum)}</b>
      </p>
      {ways.length > 1 || toConfirm > 0 ? (
        <p className="admin-note-in basis-full flex flex-wrap justify-end gap-x-4 gap-y-0.5 text-sm text-muted tabular-nums [animation-delay:80ms]">
          {ways.map(([way, n]) => <span key={way}>{PAYMENT_SHORT[way] ?? way} <b className="font-semibold text-navy">{total(n)}</b></span>)}
          {toConfirm > 0 && <span style={{ color: statusOf('pending').color }}>To confirm <b className="font-semibold">{total(toConfirm)}</b></span>}
        </p>
      ) : null}
      {partial && <p className="basis-full text-right text-xs text-muted">Only the latest {LIST_LIMIT} orders are loaded, so this month may have more.</p>}
    </div>
  );
}

function OrderDetails({ order: o, deleting, onDelete }: { order: Order; deleting: boolean; onDelete: (() => void) | null }) {
  const lines = linesOf(o);
  const photos = photosOf(o);
  const songs = songsOf(o);
  return (
    <div className="border-t border-navy/10 px-4 py-3 grid md:grid-cols-2 gap-4 text-sm text-navy">
      <div className="space-y-1">
        <p>
          <b>WhatsApp:</b>{' '}
          <a
            className="font-semibold text-[#1d7a45] underline underline-offset-2 hover:text-navy"
            href={whatsappLink(o.phone, greeting(o))} target="_blank" rel="noopener noreferrer"
            title={`Chat with ${o.customer_name} on WhatsApp`}
          >
            {o.phone}
          </a>
        </p>
        <p><b>Email:</b> <a className="underline" href={`mailto:${o.email}`}>{o.email}</a></p>
        <p><b>Delivery:</b> {o.delivery_text}</p>
        {o.address && <p><b>Address:</b> {o.address}</p>}
        {o.bracelet_size && <p><b>Bracelet:</b> {o.bracelet_size}{o.base_color ? `, ${o.base_color}` : ''}</p>}
        {o.notes && <p className="whitespace-pre-line"><b>Notes:</b> {o.notes}</p>}
        {o.status === 'cancelled' && <p className="text-danger"><b>Cancelled by {o.cancelled_by ?? 'shop'}</b>{o.cancel_reason ? `: ${o.cancel_reason}` : ''}</p>}
        {!o.email_sent_at && <p className="text-[#b7791f]">The order email was not sent.</p>}
      </div>
      <div>
        <ul className="space-y-1.5">
          {lines.map((l, i) => (
            <li key={i} className="flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- Supabase thumbnails */}
              {l.file && <img src={thumbUrl(l.file)} alt="" loading="lazy" className="w-9 h-9 object-contain rounded bg-sky-tint-light/50" />}
              <span className="flex-1">{l.qty > 1 ? `${l.qty} × ` : ''}{l.name}</span>
              {l.price !== undefined && <span className="tabular-nums">{money(Number(l.price) * l.qty)}</span>}
            </li>
          ))}
        </ul>
        {photos.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="font-bold">Customer photo{photos.length === 1 ? '' : 's'}</p>
            {photos.map((p, i) => <CustomerPhoto key={i} photo={p} fileName={`order-${o.order_number}-photo-${i + 1}`} />)}
          </div>
        )}
        {songs.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="font-bold">Spotify song{songs.length === 1 ? '' : 's'}</p>
            {songs.map((s, i) => <SpotifySong key={i} song={s} fileName={`order-${o.order_number}-spotify-${i + 1}`} />)}
          </div>
        )}
        <div className="mt-3 pt-2 border-t border-dashed border-navy/20 space-y-0.5 tabular-nums">
          <p className="flex justify-between"><span>Items</span><span>{money(o.subtotal_aed)}</span></p>
          {Number(o.discount_aed) > 0 && <p className="flex justify-between text-success"><span>Promo {o.discount_code}</span><span>−{money(o.discount_aed)}</span></p>}
          <p className="flex justify-between"><span>Delivery</span><span>{money(o.delivery_fee_aed)}</span></p>
          <p className="flex justify-between font-bold"><span>Total</span><span>{money(o.total_aed)}</span></p>
        </div>
      </div>
      {onDelete && <div className="md:col-span-2 flex justify-end border-t border-navy/10 pt-3">
        <button
          type="button" onClick={onDelete} disabled={deleting}
          className="min-h-10 px-4 rounded-full border-2 border-danger/40 text-danger font-semibold text-sm hover:bg-danger hover:text-white transition-colors disabled:opacity-60"
        >
          {deleting ? 'Deleting…' : 'Delete order'}
        </button>
      </div>}
    </div>
  );
}
