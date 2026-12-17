"use client";

import { useEffect, useMemo, useState } from 'react';
import { thumbUrl } from '../charmEditor/stripImages';
import type { AdminProduct } from '../../lib/adminProducts';
import { api, INPUT, Note, PRIMARY, Toggle, chip, money, useCanEdit } from './adminUi';
import ProductEditor from './ProductEditor';
import { necklaceSoldOutText } from './NecklaceStock';

const PAGES = [
  { id: '', label: 'All' },
  { id: 'links', label: 'Charms' },
  { id: 'bracelets', label: 'Bracelets' },
  { id: 'necklaces', label: 'Necklaces' },
  { id: 'watch', label: 'Watches' },
  { id: 'keychain', label: 'Keychains' },
];

const fileOf = (p: AdminProduct) => (p.image_path ?? p.image_url)!;

/** Every product, grouped by section, with quick sold out / hide switches and an editor. */
export default function ProductsTab() {
  const [products, setProducts] = useState<AdminProduct[] | null>(null);
  const [note, setNote] = useState<{ text: string; type: 'error' | 'ok' | 'warn' } | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState('');
  const [editing, setEditing] = useState<AdminProduct | 'new' | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const canEdit = useCanEdit();

  const load = async () => {
    const d = await api('GET', '/api/admin/products');
    if (d.success) setProducts(d.products as AdminProduct[]);
    else setNote({ text: d.error ?? 'Could not load the products.', type: 'error' });
  };
  useEffect(() => { load(); }, []);

  /** Puts a saved product in the list (new ones at the end of their section). */
  const saved = (product: AdminProduct, problem: string | null) => {
    setProducts(list => {
      if (!list) return [product];
      const i = list.findIndex(p => p.id === product.id);
      return i < 0 ? [...list, product] : list.map(p => (p.id === product.id ? product : p));
    });
    setEditing(null);
    setNote(problem
      ? { text: `Saved “${product.name}”, but no bracelet picture could be made (${problem}). It shows as its whole photo in the builder. Try a photo with a see-through background and the link at the top.`, type: 'warn' }
      : { text: `Saved “${product.name}”. The sites show it within a minute.`, type: 'ok' });
  };

  const deleted = (product: AdminProduct) => {
    setProducts(list => list?.filter(p => p.id !== product.id) ?? null);
    setEditing(null);
    setNote({ text: `Deleted “${product.name}”. It’s gone from the sites within a minute.`, type: 'ok' });
  };

  /** After a section-wide price change: puts the new prices in the list. */
  const sectionSaved = (updated: AdminProduct[], section: string) => {
    const byId = new Map(updated.map(p => [p.id, p]));
    setProducts(list => list?.map(p => byId.get(p.id) ?? p) ?? null);
    setNote({ text: `All ${updated.length} in “${section}” now cost ${money(updated[0].price_aed)}. The sites show it within a minute.`, type: 'ok' });
  };

  const quickSet = async (p: AdminProduct, fields: Partial<AdminProduct>) => {
    setSaving(p.id);
    setProducts(list => list?.map(x => (x.id === p.id ? { ...x, ...fields } : x)) ?? null);
    const d = await api('PATCH', '/api/admin/products', { id: p.id, ...fields });
    setSaving(null);
    if (d.success) setProducts(list => list?.map(x => (x.id === p.id ? d.product as AdminProduct : x)) ?? null);
    else {
      setProducts(list => list?.map(x => (x.id === p.id ? p : x)) ?? null);
      setNote({ text: d.error ?? 'Could not save. Please try again.', type: 'error' });
    }
  };

  const sections = useMemo(() => {
    const q = search.trim().toLowerCase();
    const groups = new Map<string, AdminProduct[]>();
    for (const p of products ?? []) {
      if (page && p.category !== page) continue;
      if (q && !`${p.name} ${p.section} ${p.builder_category ?? ''}`.toLowerCase().includes(q)) continue;
      const list = groups.get(p.section) ?? [];
      list.push(p);
      groups.set(p.section, list);
    }
    return [...groups.entries()];
  }, [products, search, page]);

  if (!products) return note ? <Note note={note} /> : <p className="text-muted">Loading products…</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" placeholder="Search products…" value={search} onChange={e => setSearch(e.target.value)} className={`${INPUT} !w-auto flex-1 min-w-48`} aria-label="Search products" />
        {canEdit && <button onClick={() => setEditing('new')} className={PRIMARY}>+ Add product</button>}
      </div>
      <div className="flex flex-wrap gap-2">
        {PAGES.map(p => <button key={p.id} onClick={() => setPage(p.id)} className={chip(page === p.id)}>{p.label}</button>)}
      </div>
      <Note note={note} />

      {sections.length === 0 && <p className="text-muted">No products match.</p>}
      {sections.map(([section, list]) => (
        <section key={section} className="bg-white rounded-2xl border border-navy/10 shadow-[0_1px_3px_rgba(28,43,75,0.05)] overflow-hidden">
          <div className="px-4 py-2.5 bg-sky-tint-light flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 className="font-bold text-navy flex items-baseline gap-2">
              {section}
              <span className="text-sm font-normal text-muted">{list.length} · {list[0].builder_category ? `builder: ${list[0].builder_category}` : 'not in the builder'}</span>
            </h2>
            {canEdit && <SectionPrice section={section} all={products.filter(p => p.section === section)} onSaved={sectionSaved} />}
          </div>
          <ul className="divide-y divide-navy/10">
            {list.map(p => (
              <li key={p.id} className={`flex flex-wrap items-center gap-3 px-4 py-2.5 ${p.is_active ? '' : 'bg-navy/[0.03]'}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- Supabase thumbnails, already small */}
                <img src={thumbUrl(fileOf(p))} alt="" loading="lazy" className={`w-14 h-14 object-contain rounded-lg bg-sky-tint-light/50 ${p.is_active ? '' : 'opacity-40'}`} />
                <div className="flex-1 min-w-40">
                  <p className={`font-semibold ${p.is_active ? 'text-navy' : 'text-muted line-through'}`}>{p.name}</p>
                  <p className="text-sm text-muted">
                    {money(p.price_aed)}
                    {!p.is_active && <span className="ml-2 text-navy font-semibold">Hidden</span>}
                    {p.sold_out && <span className="ml-2 text-danger font-semibold">Sold out</span>}
                    {p.builder_category && !p.has_picture && <span className="ml-2 text-[#b7791f]">No bracelet picture</span>}
                  </p>
                  {p.category === 'necklaces' && necklaceSoldOutText(p.sold_out_options) && (
                    <p className="text-sm text-danger font-semibold">{necklaceSoldOutText(p.sold_out_options)}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <Toggle label="Sold out" on={p.sold_out} disabled={!canEdit || saving === p.id} onChange={on => quickSet(p, { sold_out: on })} />
                  <Toggle label="Shown" on={p.is_active} disabled={!canEdit || saving === p.id} onChange={on => quickSet(p, { is_active: on })} />
                  {canEdit && <button onClick={() => setEditing(p)} className="min-h-9 px-4 rounded-full border border-navy/20 text-sm font-semibold text-navy hover:bg-sky-tint-light">Edit</button>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {editing && (
        <ProductEditor
          product={editing === 'new' ? null : editing}
          products={products}
          onClose={() => setEditing(null)}
          onSaved={saved}
          onDeleted={deleted}
        />
      )}
    </div>
  );
}

/**
 * "Price for all" in a section's header: one price for every product in the
 * section, hidden ones too. Single products can still be changed with Edit.
 */
function SectionPrice({ section, all, onSaved }: { section: string; all: AdminProduct[]; onSaved: (updated: AdminProduct[], section: string) => void }) {
  const prices = [...new Set(all.map(p => p.price_aed))];
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = () => { setPrice(prices.length === 1 ? String(prices[0]) : ''); setError(null); setOpen(true); };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(price);
    if (price.trim() === '' || !Number.isFinite(n) || n < 0) return setError('Please enter a price (0 or more).');
    const hidden = all.filter(p => !p.is_active).length;
    if (!confirm(`Set all ${all.length} in “${section}” to ${money(n)}?${hidden ? ` This includes ${hidden} hidden.` : ''}`)) return;
    setBusy(true);
    setError(null);
    const d = await api('POST', '/api/admin/products/section-price', { section, price_aed: n });
    setBusy(false);
    if (!d.success) return setError(d.error ?? 'Could not save. Please try again.');
    setOpen(false);
    onSaved(d.products as AdminProduct[], section);
  };

  if (!open) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted">{prices.length === 1 ? money(prices[0]) : 'Mixed prices'}</span>
        <button onClick={start} className="min-h-9 px-4 rounded-full border border-navy/20 bg-white font-semibold text-navy hover:bg-sky-tint">Price for all</button>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="flex flex-wrap items-center gap-2 text-sm">
      <label className="flex items-center gap-2 font-semibold text-navy">
        All {all.length} for
        <input
          autoFocus type="number" inputMode="decimal" min="0" step="0.01" value={price} onChange={e => setPrice(e.target.value)}
          className="w-24 min-h-9 px-2.5 border-2 border-navy/25 rounded-lg text-base text-navy outline-none focus:border-accent-blue bg-white"
          aria-label={`Price for every product in ${section}`}
        />
        AED
      </label>
      <button type="submit" disabled={busy} className="min-h-9 px-4 rounded-full bg-navy text-white font-bold hover:bg-pastel-blue hover:text-navy disabled:opacity-60">{busy ? 'Saving…' : 'Save'}</button>
      <button type="button" disabled={busy} onClick={() => setOpen(false)} className="min-h-9 px-3 rounded-full font-semibold text-navy hover:bg-white">Cancel</button>
      {error && <p role="alert" className="basis-full text-danger font-medium">{error}</p>}
    </form>
  );
}
