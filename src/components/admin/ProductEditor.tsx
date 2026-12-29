"use client";

import { useEffect, useMemo, useState } from 'react';
import { photoUrl } from '../charmEditor/stripImages';
import type { AdminProduct } from '../../lib/adminProducts';
import { DESCRIPTION_MAX } from '../../lib/productLimits';
import { daysAfter, firstDayOf, lastDayOf, saleOf, today } from '../../lib/adminSale';
import type { SoldOutOptions } from '../../lib/necklace';
import { api, INPUT, LABEL, money, Note, PRIMARY, SECONDARY, Toggle } from './adminUi';
import NecklaceStock from './NecklaceStock';

const PAGES = [
  { id: 'links', label: 'Charms' },
  { id: 'bracelets', label: 'Bracelets' },
  { id: 'necklaces', label: 'Necklaces' },
  { id: 'watch', label: 'Watches' },
  { id: 'keychain', label: 'Keychains' },
];

const KINDS = [
  { id: 'charm', label: 'Charm' },
  { id: 'plain', label: 'Plain link' },
  { id: 'dangling', label: 'Dangling (something hangs from the link)' },
  { id: 'magnet', label: 'Magnet heart' },
  { id: 'twin_chain', label: 'Twin chain (takes two links)' },
  { id: 'watch', label: 'Watch' },
  { id: 'other', label: 'Other' },
];

type Form = {
  name: string;
  section: string;
  category: string;
  builder_category: string;
  kind: string;
  metal: string;
  price_aed: string;
  /** Empty = no sale; the days are UAE days, the last one included. */
  sale_price_aed: string;
  sale_from: string;
  sale_until: string;
  description: string;
  sold_out: boolean;
  is_active: boolean;
};

const SALE_KEYS = ['sale_price_aed', 'sale_from', 'sale_until'] as const;

/**
 * The days a new sale starts with: the product's own, else the sale on now
 * (or coming) in the shop, else today for a week.
 */
function saleDays(p: AdminProduct | null, products: AdminProduct[]) {
  const own = p?.sale_starts_at && p.sale_ends_at ? p : null;
  const running = own ?? products.find(x => saleOf(x));
  if (running?.sale_starts_at && running.sale_ends_at) return { from: firstDayOf(running.sale_starts_at), until: lastDayOf(running.sale_ends_at) };
  return { from: today(), until: daysAfter(today(), 6) };
}

const formOf = (p: AdminProduct | null, products: AdminProduct[]): Form => ({
  name: p?.name ?? '',
  section: p?.section ?? '',
  category: p?.category ?? 'links',
  builder_category: p?.builder_category ?? '',
  kind: p?.kind ?? 'charm',
  metal: p?.metal ?? '',
  price_aed: p ? String(p.price_aed) : '',
  sale_price_aed: p?.sale_price_aed != null ? String(p.sale_price_aed) : '',
  sale_from: saleDays(p, products).from,
  sale_until: saleDays(p, products).until,
  description: p?.description ?? '',
  sold_out: p?.sold_out ?? false,
  is_active: p?.is_active ?? true,
});

const MAX_PHOTO_MB = 10;
/** Bracelet photos narrower than this make a blurry bracelet picture (as in src/lib/charmPictures.mjs). */
const MIN_PHOTO_PX = 300;

/** Adds a product (product = null) or edits one: its details and, optionally, a new photo. */
export default function ProductEditor({ product, products, onClose, onSaved, onDeleted }: {
  product: AdminProduct | null;
  products: AdminProduct[];
  onClose: () => void;
  onSaved: (product: AdminProduct, problem: string | null) => void;
  onDeleted: (product: AdminProduct) => void;
}) {
  const [form, setForm] = useState<Form>(() => formOf(product, products));
  // The necklace's sold out chains, flowers and letters (saved with the rest)
  const [soldOutOptions, setSoldOutOptions] = useState<SoldOutOptions>(() => product?.sold_out_options ?? {});
  const optionsChanged = JSON.stringify(soldOutOptions) !== JSON.stringify(product?.sold_out_options ?? {});
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; type: 'error' } | null>(null);
  // The picked photo's size in pixels, to warn when it's too small for a sharp bracelet picture
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const remove = async () => {
    if (!product || busy) return;
    setBusy('Deleting…');
    setNote(null);
    const d = await api('DELETE', '/api/admin/products', { id: product.id });
    setBusy(null);
    if (d.success) onDeleted(product);
    else {
      setConfirmDelete(false);
      setNote({ text: d.error ?? 'Could not delete. Please try again.', type: 'error' });
    }
  };

  const sections = useMemo(() => [...new Set(products.map(p => p.section))].sort(), [products]);
  const builderCategories = useMemo(() => [...new Set(products.map(p => p.builder_category).filter(Boolean) as string[])].sort(), [products]);

  // Close with Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm(f => ({ ...f, [key]: value }));

  /** A new product in an existing section starts with that section's settings. */
  const pickSection = (section: string) => {
    const like = !product && products.find(p => p.section === section);
    setForm(f => like
      ? { ...f, section, category: like.category, builder_category: like.builder_category ?? '', kind: like.kind, metal: like.metal ?? '', price_aed: f.price_aed || String(like.price_aed) }
      : { ...f, section });
  };

  const pickFile = (picked: File | undefined) => {
    setNote(null);
    if (!picked) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(picked.type)) return setNote({ text: 'Please pick a PNG, JPG or WebP photo.', type: 'error' });
    if (picked.size > MAX_PHOTO_MB * 1024 * 1024) return setNote({ text: `That photo is over ${MAX_PHOTO_MB} MB. Please make it smaller.`, type: 'error' });
    setFile(picked);
    setPreview(URL.createObjectURL(picked));
    setSize(null);
    createImageBitmap(picked).then(b => { setSize({ w: b.width, h: b.height }); b.close(); }).catch(() => {});
  };
  const tooSmall = !!size && !!form.builder_category && size.w < MIN_PHOTO_PX;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!product && !file) return setNote({ text: 'Please add a photo.', type: 'error' });
    if (product && !file && !optionsChanged && Object.keys(changedFields(product, products, form)).length === 0) return onClose();
    if (form.sale_price_aed !== '' && !(Number(form.sale_price_aed) < Number(form.price_aed))) {
      return setNote({ text: `The sale price has to be lower than the price (${money(form.price_aed)}).`, type: 'error' });
    }
    if (form.sale_price_aed !== '' && form.sale_until < form.sale_from) return setNote({ text: 'The sale’s last day can’t be before its first day.', type: 'error' });
    setNote(null);

    let original: string | undefined;
    if (file) {
      setBusy('Uploading the photo…');
      const link = await api('POST', '/api/admin/upload', { contentType: file.type });
      if (!link.success) { setBusy(null); return setNote({ text: link.error ?? 'Could not upload the photo.', type: 'error' }); }
      try {
        const res = await fetch(String(link.uploadUrl), { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
        if (!res.ok) throw new Error(String(res.status));
      } catch {
        setBusy(null);
        return setNote({ text: 'The photo did not upload. Please check your connection and try again.', type: 'error' });
      }
      original = String(link.original);
    }

    setBusy(file ? 'Making the pictures…' : 'Saving…');
    const fields = { ...form, ...(original ? { original } : {}) };
    const options = optionsChanged ? { sold_out_options: soldOutOptions } : {};
    const d = product
      ? await api('PATCH', '/api/admin/products', { id: product.id, ...changedFields(product, products, fields), ...options })
      : await api('POST', '/api/admin/products', { ...fields, ...options });
    setBusy(null);
    if (d.success) onSaved(d.product as AdminProduct, (d.problem as string | null) ?? null);
    else setNote({ text: d.error ?? 'Could not save. Please try again.', type: 'error' });
  };

  const currentPhoto = product ? photoUrl((product.image_path ?? product.image_url)!) : null;

  return (
    <div className="fixed inset-0 z-50 bg-navy/40 grid place-items-center p-3" onClick={() => !busy && onClose()}>
      <form
        onSubmit={save} onClick={e => e.stopPropagation()}
        role="dialog" aria-modal="true" aria-labelledby="editor-title"
        className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto bg-white rounded-3xl p-5 space-y-4 shadow-xl"
      >
        <div className="flex items-center gap-3">
          <h2 id="editor-title" className="text-xl font-bold text-navy mr-auto">{product ? `Edit “${product.name}”` : 'Add a product'}</h2>
          <button type="button" onClick={onClose} disabled={!!busy} className="w-10 h-10 grid place-items-center rounded-full hover:bg-sky-tint-light text-navy" aria-label="Close">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="w-5 h-5" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>

        <div className="grid sm:grid-cols-[180px_1fr] gap-4">
          <div>
            <span className={LABEL}>Photo</span>
            <label className="block cursor-pointer rounded-2xl border-2 border-dashed border-navy/25 hover:border-accent-blue bg-sky-tint-light/40 aspect-square overflow-hidden">
              {preview || currentPhoto
                // eslint-disable-next-line @next/next/no-img-element -- a local preview or a Supabase photo
                ? <img src={preview ?? currentPhoto!} alt="" className="w-full h-full object-contain" />
                : <span className="h-full grid place-items-center text-sm text-muted text-center px-3">Tap to add a photo</span>}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={e => pickFile(e.target.files?.[0])} />
            </label>
            {tooSmall && (
              <p role="status" className="admin-note-in mt-2 rounded-xl bg-cream px-3 py-2 text-sm font-medium text-navy">
                Only {size!.w}×{size!.h} pixels: too small for a sharp bracelet picture.
              </p>
            )}
          </div>

          <div className="space-y-3">
            <label className="block">
              <span className={LABEL}>Name</span>
              <input required value={form.name} onChange={e => set('name', e.target.value)} className={INPUT} maxLength={80} />
            </label>
            <label className="block">
              <span className={LABEL}>Section</span>
              <input required list="admin-sections" value={form.section} onChange={e => pickSection(e.target.value)} className={INPUT} maxLength={80} />
              <datalist id="admin-sections">{sections.map(s => <option key={s} value={s} />)}</datalist>
            </label>
            <label className="block">
              <span className={LABEL}>Price (AED)</span>
              <input required type="number" inputMode="decimal" min="0" step="0.01" value={form.price_aed} onChange={e => set('price_aed', e.target.value)} className={INPUT} />
            </label>
            <label className="block">
              <span className={LABEL}>Sale price (AED)</span>
              <input placeholder="None" type="number" inputMode="decimal" min="0" step="0.01" value={form.sale_price_aed} onChange={e => set('sale_price_aed', e.target.value)} className={INPUT} />
            </label>
          </div>
        </div>

        {form.sale_price_aed !== '' && <SaleDays form={form} set={set} />}

        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block">
            <span className={LABEL}>Main site page</span>
            <select value={form.category} onChange={e => set('category', e.target.value)} className={INPUT}>
              {PAGES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className={LABEL}>Builder category</span>
            <input
              list="admin-builder-categories" value={form.builder_category} onChange={e => set('builder_category', e.target.value)} className={INPUT} maxLength={80}
              placeholder="Not in the builder"
            />
            <datalist id="admin-builder-categories">{builderCategories.map(c => <option key={c} value={c} />)}</datalist>
          </label>
          <label className="block">
            <span className={LABEL}>On the bracelet it is a…</span>
            <select value={form.kind} onChange={e => set('kind', e.target.value)} className={INPUT}>
              {KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className={LABEL}>Metal</span>
            <select value={form.metal} onChange={e => set('metal', e.target.value)} className={INPUT}>
              <option value="">None</option>
              <option value="silver">Silver</option>
              <option value="gold">Gold</option>
            </select>
          </label>
        </div>

        {/* Pre-made bracelets and the necklace show it in their popup on the main site */}
        {(form.category === 'bracelets' || form.category === 'necklaces' || form.description) && (
          <label className="block">
            <span className={LABEL}>Description</span>
            <textarea
              value={form.description} onChange={e => set('description', e.target.value)} maxLength={DESCRIPTION_MAX} rows={3}
              className={`${INPUT} min-h-24 py-2.5 resize-y`}
            />
          </label>
        )}

        {form.category === 'necklaces' && <NecklaceStock value={soldOutOptions} onChange={setSoldOutOptions} disabled={!!busy} />}

        <Toggle label={form.category === 'necklaces' ? 'Whole necklace sold out' : 'Sold out'} on={form.sold_out} onChange={on => set('sold_out', on)} />

        <Note note={note} />
        {confirmDelete && product ? (
          <div role="alertdialog" aria-labelledby="delete-title" className="rounded-2xl border border-danger/30 bg-danger/5 p-4 space-y-3">
            <p id="delete-title" className="font-semibold text-navy">Delete “{product.name}” for good?</p>
            <p className="text-sm text-navy/75">
              It disappears from both sites and this list, and can’t be brought back. You’d have to add it again.
              Past orders keep it.
            </p>
            <div className="flex flex-wrap gap-2 justify-end">
              <button type="button" onClick={() => setConfirmDelete(false)} disabled={!!busy} className={SECONDARY}>Keep it</button>
              <button type="button" onClick={remove} disabled={!!busy} className="lift min-h-11 px-5 rounded-full bg-danger text-white font-bold hover:bg-danger/85 disabled:opacity-60">
                {busy ? 'Deleting…' : 'Delete product'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 justify-end">
            {product && !busy && (
              <button type="button" onClick={() => setConfirmDelete(true)} className="mr-auto min-h-11 px-2 text-sm font-semibold text-danger hover:underline underline-offset-4">
                Delete product
              </button>
            )}
            {busy && <span className="text-sm text-muted mr-auto" role="status">{busy}</span>}
            <button type="button" onClick={onClose} disabled={!!busy} className={SECONDARY}>Cancel</button>
            <button disabled={!!busy} className={PRIMARY}>{product ? 'Save changes' : 'Add product'}</button>
          </div>
        )}
      </form>
    </div>
  );
}

/** The sale's first and last day. */
function SaleDays({ form, set }: { form: Form; set: <K extends keyof Form>(key: K, value: Form[K]) => void }) {
  const lower = form.price_aed !== '' && Number(form.sale_price_aed) < Number(form.price_aed);
  return (
    <div className="admin-note-in rounded-2xl bg-sky-tint-light/60 p-4 space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className={LABEL}>Sale starts</span>
          <input required type="date" value={form.sale_from} onChange={e => set('sale_from', e.target.value)} className={INPUT} />
        </label>
        <label className="block">
          <span className={LABEL}>Last day of the sale</span>
          <input required type="date" min={form.sale_from} value={form.sale_until} onChange={e => set('sale_until', e.target.value)} className={INPUT} />
        </label>
      </div>
      {!lower && <p className="admin-note-in text-sm font-semibold text-danger">The sale price has to be lower than the price.</p>}
    </div>
  );
}

/** Only what changed (so an edit never overwrites something it didn't touch). A changed sale sends all its fields. */
function changedFields(product: AdminProduct, products: AdminProduct[], fields: Form & { original?: string }) {
  const before = formOf(product, products);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (key === 'original' || before[key as keyof Form] !== value) out[key] = value;
  }
  const saleChanged = before.sale_price_aed !== fields.sale_price_aed || (fields.sale_price_aed !== '' && SALE_KEYS.some(k => before[k] !== fields[k]));
  for (const k of SALE_KEYS) delete out[k];
  if (saleChanged) for (const k of SALE_KEYS) out[k] = fields[k];
  return out;
}
