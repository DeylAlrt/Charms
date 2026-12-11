"use client";

import { useEffect, useMemo, useState } from 'react';
import { thumbUrl } from '../charmEditor/stripImages';
import type { AdminProduct } from '../../lib/adminProducts';
import { api, INPUT, Note, PRIMARY, Toggle, chip, money } from './adminUi';
import ProductEditor from './ProductEditor';

const PAGES = [
  { id: '', label: 'All' },
  { id: 'links', label: 'Charm links' },
  { id: 'bracelets', label: 'Bracelets' },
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
      ? { text: `Saved “${product.name}”, but no bracelet picture could be made (${problem}). It shows as its whole photo in the builder — try a photo with a see-through background and the link at the top.`, type: 'warn' }
      : { text: `Saved “${product.name}”. The sites show it within a minute.`, type: 'ok' });
  };

  const deleted = (product: AdminProduct) => {
    setProducts(list => list?.filter(p => p.id !== product.id) ?? null);
    setEditing(null);
    setNote({ text: `Deleted “${product.name}”. It’s gone from the sites within a minute.`, type: 'ok' });
  };

  const quickSet = async (p: AdminProduct, fields: Partial<AdminProduct>) => {
    setSaving(p.id);
    setProducts(list => list?.map(x => (x.id === p.id ? { ...x, ...fields } : x)) ?? null);
    const d = await api('PATCH', '/api/admin/products', { id: p.id, ...fields });
    setSaving(null);
    if (d.success) setProducts(list => list?.map(x => (x.id === p.id ? d.product as AdminProduct : x)) ?? null);
    else {
      setProducts(list => list?.map(x => (x.id === p.id ? p : x)) ?? null);
      setNote({ text: d.error ?? 'Could not save — please try again.', type: 'error' });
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
        <button onClick={() => setEditing('new')} className={PRIMARY}>+ Add product</button>
      </div>
      <div className="flex flex-wrap gap-2">
        {PAGES.map(p => <button key={p.id} onClick={() => setPage(p.id)} className={chip(page === p.id)}>{p.label}</button>)}
      </div>
      <Note note={note} />

      {sections.length === 0 && <p className="text-muted">No products match.</p>}
      {sections.map(([section, list]) => (
        <section key={section} className="bg-white rounded-2xl border border-navy/10 overflow-hidden">
          <h2 className="px-4 py-2.5 bg-sky-tint-light font-bold text-navy flex items-baseline gap-2">
            {section}
            <span className="text-sm font-normal text-muted">{list.length} · {list[0].builder_category ? `builder: ${list[0].builder_category}` : 'not in the builder'}</span>
          </h2>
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
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <Toggle label="Sold out" on={p.sold_out} disabled={saving === p.id} onChange={on => quickSet(p, { sold_out: on })} />
                  <Toggle label="Shown" on={p.is_active} disabled={saving === p.id} onChange={on => quickSet(p, { is_active: on })} />
                  <button onClick={() => setEditing(p)} className="min-h-9 px-4 rounded-full border border-navy/20 text-sm font-semibold text-navy hover:bg-sky-tint-light">Edit</button>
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
