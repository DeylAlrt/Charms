"use client";

import { useEffect, useState } from 'react';
import { thumbUrl } from '../charmEditor/stripImages';
import { api, Note, chip, money, useCanEdit, whatsappLink } from './adminUi';
import CustomerPhoto, { type OrderPhoto } from './CustomerPhoto';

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

type RawPhoto = { path?: string; crop?: OrderPhoto['crop'] };
type RawLine = { name?: string; qty?: number; file?: string; unit_price_aed?: number; photo?: RawPhoto };
type RawItems = { charms?: RawLine[]; photos?: (RawPhoto & { slot?: number; name?: string })[] } | RawLine[] | null;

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

const when = (iso: string) => new Date(iso).toLocaleString('en-AE', { timeZone: 'Asia/Dubai', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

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
      if (d.success) setOrders(d.orders as Order[]);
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
    if (status === 'cancelled' && !confirm(`Cancel order #${order.order_number}? This can’t be undone (any promo code use is given back). The customer isn’t emailed. Let them know yourself.`)) return;
    setSaving(order.id);
    const d = await api('PATCH', '/api/admin/orders', { id: order.id, status });
    setSaving(null);
    if (d.success) {
      setOrders(list => list?.map(o => (o.id === order.id ? d.order as Order : o)) ?? null);
      setNote({ text: `Order #${order.order_number} is now “${statusOf(status).label}”.`, type: 'ok' });
    } else setNote({ text: d.error ?? 'Could not change the status.', type: 'error' });
  };

  const remove = async (order: Order) => {
    const giveBack = order.status === 'cancelled' ? '' : ' It’s cancelled first, so its stock and any promo code use are given back.';
    if (!confirm(`Delete order #${order.order_number} (${order.customer_name})? It’s removed for good, with any customer photos.${giveBack} The customer isn’t emailed.`)) return;
    setSaving(order.id);
    const d = await api('DELETE', '/api/admin/orders', { id: order.id });
    setSaving(null);
    if (d.success) {
      setOrders(list => list?.filter(o => o.id !== order.id) ?? null);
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
      {!orders ? <p className="text-muted">Loading orders…</p> : orders.length === 0 ? <p className="text-muted">No orders here.</p> : (
        <ul className="space-y-2">
          {orders.map(o => {
            const s = statusOf(o.status);
            const isOpen = open === o.id;
            return (
              <li key={o.id} className="bg-white rounded-2xl border border-navy/10 shadow-[0_1px_3px_rgba(28,43,75,0.05)]">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                  <button onClick={() => setOpen(isOpen ? null : o.id)} className="flex-1 min-w-52 text-left" aria-expanded={isOpen}>
                    <p className="font-bold text-navy">#{o.order_number} · {o.customer_name}</p>
                    <p className="text-sm text-muted">
                      {when(o.created_at)} · {o.source === 'builder' ? 'Bracelet' : 'Shop'} · {PAYMENT[o.payment_method]} · <b className="text-navy">{money(o.total_aed)}</b>
                    </p>
                  </button>
                  <a
                    href={whatsappLink(o.phone)} target="_blank" rel="noopener noreferrer"
                    className="min-h-10 px-3 rounded-full inline-flex items-center gap-1.5 text-sm font-semibold text-[#1d7a45] bg-[#e7f6ec] hover:bg-[#d3efdd] tabular-nums"
                    aria-label={`WhatsApp ${o.customer_name} on ${o.phone}`} title="Chat on WhatsApp"
                  >
                    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden="true">
                      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z" />
                    </svg>
                    {o.phone}
                  </a>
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
      )}
    </div>
  );
}

function OrderDetails({ order: o, deleting, onDelete }: { order: Order; deleting: boolean; onDelete: (() => void) | null }) {
  const lines = linesOf(o);
  const photos = photosOf(o);
  return (
    <div className="border-t border-navy/10 px-4 py-3 grid md:grid-cols-2 gap-4 text-sm text-navy">
      <div className="space-y-1">
        <p><b>WhatsApp:</b> <a className="underline" href={whatsappLink(o.phone)} target="_blank" rel="noopener noreferrer">{o.phone}</a></p>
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
