"use client";

import { askConfirm } from './ConfirmBox';
import { useEffect, useMemo, useRef, useState } from 'react';
import { thumbUrl } from '../charmEditor/stripImages';
import type { AdminProduct } from '../../lib/adminProducts';
import { api, INPUT, Note, PRIMARY, chip, money, useCanEdit, type ApiResult } from './adminUi';
import ProductEditor from './ProductEditor';
import { necklaceSoldOutText } from './NecklaceStock';
import { daysAfter, firstDayOf, lastDayOf, saleOf, shortDay, today } from '../../lib/adminSale';

const PAGES = [
  { id: '', label: 'All' },
  { id: 'links', label: 'Charms' },
  { id: 'bracelets', label: 'Bracelets' },
  { id: 'necklaces', label: 'Necklaces' },
  { id: 'watch', label: 'Watches' },
  { id: 'keychain', label: 'Keychains' },
];

const fileOf = (p: AdminProduct) => (p.image_path ?? p.image_url)!;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// The product table's columns: tick box (editors only), photo, product, price (computers), sold out, edit (editors only)
const COLS_EDIT = 'grid-cols-[20px_36px_minmax(0,1fr)_44px_32px] sm:grid-cols-[20px_48px_minmax(0,1fr)_104px_76px_64px]';
const COLS_VIEW = 'grid-cols-[36px_minmax(0,1fr)_44px] sm:grid-cols-[48px_minmax(0,1fr)_104px_76px]';

/**
 * Every product, in folding sections, with a sold out count and filter, quick
 * sold out switches, tick boxes to change several at once, and an editor.
 */
export default function ProductsTab() {
  const [products, setProducts] = useState<AdminProduct[] | null>(null);
  const [note, setNote] = useState<{ text: string; type: 'error' | 'ok' | 'warn' } | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState('');
  /** Only the sold out products. */
  const [soldOnly, setSoldOnly] = useState(false);
  /** Sections opened or closed by hand (the rest follow the filters: open while searching or filtering). */
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<AdminProduct | 'new' | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const canEdit = useCanEdit();
  const lastTicked = useRef<string | null>(null);
  const searchBox = useRef<HTMLInputElement>(null);

  const load = async () => {
    const d = await api('GET', '/api/admin/products');
    if (d.success) setProducts(d.products as AdminProduct[]);
    else setNote({ text: d.error ?? 'Could not load the products.', type: 'error' });
  };
  useEffect(() => { load(); }, []);

  // A "done" message goes away by itself; problems stay until the next one
  useEffect(() => {
    if (note?.type !== 'ok') return;
    const t = setTimeout(() => setNote(n => (n === note ? null : n)), 6000);
    return () => clearTimeout(t);
  }, [note]);

  // New filters: sections go back to following them
  useEffect(() => { setOpened({}); }, [search, page, soldOnly]);

  // "/" jumps to the search box (when not typing somewhere else)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key !== '/' || e.metaKey || e.ctrlKey || el.closest('input, textarea, select, [contenteditable]')) return;
      e.preventDefault();
      searchBox.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /** Puts a saved product in the list (new ones at the end of their section). */
  const saved = (product: AdminProduct, problem: string | null) => {
    setProducts(list => {
      if (!list) return [product];
      const i = list.findIndex(p => p.id === product.id);
      return i < 0 ? [...list, product] : list.map(p => (p.id === product.id ? product : p));
    });
    setEditing(null);
    setNote(problem
      ? { text: `Saved “${product.name}”, but no bracelet picture could be made (${problem}). It shows as its whole photo in the builder. A bigger photo with the link at the top works best.`, type: 'warn' }
      : { text: `Saved “${product.name}”. The sites show it within a minute.`, type: 'ok' });
  };

  const deleted = (product: AdminProduct) => {
    setProducts(list => list?.filter(p => p.id !== product.id) ?? null);
    setSelected(s => { const next = new Set(s); next.delete(product.id); return next; });
    setEditing(null);
    setNote({ text: `Deleted “${product.name}”. It’s gone from the sites within a minute.`, type: 'ok' });
  };

  /** After a section-wide price change: puts the new prices in the list. */
  const sectionSaved = (updated: AdminProduct[], section: string) => {
    const byId = new Map(updated.map(p => [p.id, p]));
    setProducts(list => list?.map(p => byId.get(p.id) ?? p) ?? null);
    setNote({ text: `Saved all ${updated.length} in “${section}”: ${priceText(updated)}. The sites show it within a minute.`, type: 'ok' });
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

  const chosen = useMemo(() => (products ?? []).filter(p => selected.has(p.id)), [products, selected]);

  /** After the bar changed the selected products: puts them in the list and clears the ticks. */
  const bulkSaved = (updated: AdminProduct[]) => {
    const byId = new Map(updated.map(p => [p.id, p]));
    setProducts(list => list?.map(p => byId.get(p.id) ?? p) ?? null);
    setSelected(new Set());
    setNote({ text: `Saved ${plural(updated.length, 'product')}. The sites show it within a minute.`, type: 'ok' });
  };

  /** The selected products, all switched the same way (after asking). */
  const bulkSet = async (fields: { sold_out: boolean }, verb: string) => {
    if (chosen.length === 0) return;
    const names = chosen.slice(0, 3).map(p => `“${p.name}”`).join(', ');
    const more = chosen.length > 3 ? ` and ${chosen.length - 3} more` : '';
    if (!(await askConfirm({ title: `${verb} ${plural(chosen.length, 'product')}?`, text: `${names}${more}`, yes: verb, no: 'Cancel' }))) return;
    setBulkBusy(true);
    const d = await api('POST', '/api/admin/products/bulk', { ids: chosen.map(p => p.id), ...fields });
    setBulkBusy(false);
    if (!d.success) return setNote({ text: d.error ?? 'Could not save. Please try again.', type: 'error' });
    bulkSaved(d.products as AdminProduct[]);
  };

  // What the page and search show, before the sold out filter (its count comes from this)
  const inView = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (products ?? []).filter(p =>
      (!page || p.category === page)
      && (!q || `${p.name} ${p.section} ${p.builder_category ?? ''}`.toLowerCase().includes(q)));
  }, [products, search, page]);

  const soldCount = useMemo(() => inView.filter(p => p.sold_out).length, [inView]);

  const sections = useMemo(() => {
    const groups = new Map<string, AdminProduct[]>();
    for (const p of inView) {
      if (soldOnly && !p.sold_out) continue;
      const list = groups.get(p.section) ?? [];
      list.push(p);
      groups.set(p.section, list);
    }
    return [...groups.entries()];
  }, [inView, soldOnly]);

  // The sold out filter switches off once nothing matches (e.g. the last sold out product is back in stock)
  useEffect(() => {
    if (soldOnly && products && soldCount === 0) setSoldOnly(false);
  }, [soldOnly, soldCount, products]);

  const filtering = !!search.trim() || soldOnly || sections.length === 1;
  const isOpen = (section: string) => opened[section] ?? filtering;

  /** Ticks or unticks one product; with Shift, everything between it and the last one ticked in the same section. */
  const tick = (p: AdminProduct, list: AdminProduct[], shift: boolean) => {
    setSelected(s => {
      const next = new Set(s);
      const on = !s.has(p.id);
      const from = shift && lastTicked.current ? list.findIndex(x => x.id === lastTicked.current) : -1;
      const to = list.findIndex(x => x.id === p.id);
      const range = from >= 0 ? list.slice(Math.min(from, to), Math.max(from, to) + 1) : [p];
      for (const x of range) { if (on) next.add(x.id); else next.delete(x.id); }
      return next;
    });
    lastTicked.current = p.id;
  };

  const tickSection = (list: AdminProduct[], on: boolean) => {
    setSelected(s => {
      const next = new Set(s);
      for (const p of list) { if (on) next.add(p.id); else next.delete(p.id); }
      return next;
    });
  };

  const clearFilters = () => { setSearch(''); setPage(''); setSoldOnly(false); };

  if (!products) {
    return note ? <Note note={note} /> : (
      <div className="space-y-3" aria-busy="true" aria-label="Loading products">
        <div className="sk h-11 rounded-xl" />
        <div className="sk h-9 w-2/3 rounded-full" />
        {[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="sk h-[68px] rounded-2xl" />)}
      </div>
    );
  }

  return (
    <div className={selected.size ? 'pb-36 sm:pb-28' : ''}>
      <Toolbar>
        <div className="flex items-center gap-2">
          <label className="relative flex-1 min-w-0">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="absolute left-3.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted pointer-events-none" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" />
            </svg>
            <input
              ref={searchBox} type="search" placeholder="Search products…" value={search}
              onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Escape' && setSearch('')}
              className={`${INPUT} pl-10`} aria-label="Search products"
            />
          </label>
          {canEdit && (
            <button onClick={() => setEditing('new')} className={`${PRIMARY} shrink-0 inline-flex items-center gap-2 !px-4 sm:!px-5`}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" className="w-4 h-4" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
              <span className="sm:hidden">Add</span><span className="hidden sm:inline">Add product</span>
            </button>
          )}
        </div>
        <div className="mt-3 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="-mx-4 px-4 sm:mx-0 sm:px-0 flex gap-2 overflow-x-auto no-scrollbar" role="group" aria-label="Main site page">
            {PAGES.map(p => (
              <button key={p.id} onClick={() => setPage(p.id)} aria-pressed={page === p.id} className={`${chip(page === p.id)} shrink-0`}>{p.label}</button>
            ))}
          </div>
          <button
            onClick={() => setSoldOnly(on => !on)} disabled={!soldCount && !soldOnly} aria-pressed={soldOnly}
            className={`self-start lg:self-auto shrink-0 min-h-9 pl-3.5 pr-1.5 rounded-full text-sm font-semibold border inline-flex items-center gap-2 transition-colors disabled:opacity-45 disabled:cursor-default ${soldOnly ? 'bg-navy text-white border-navy' : 'bg-white text-navy border-navy/20 enabled:hover:bg-sky-tint-light'}`}
          >
            Sold out
            <span
              key={soldCount}
              className={`admin-count min-w-6 h-6 px-1.5 grid place-items-center rounded-full text-xs tabular-nums ${soldOnly ? 'bg-white/15 text-white' : 'bg-danger/10 text-danger'}`}
            >
              {soldCount}
            </span>
          </button>
        </div>
        {note && <div key={note.text} className="admin-note-in mt-3"><Note note={note} /></div>}
      </Toolbar>

      {sections.length === 0 && (
        <div className="mt-6 rounded-2xl border border-navy/10 bg-white px-6 py-10 text-center">
          <p className="font-semibold text-navy">No products match.</p>
          <button onClick={clearFilters} className="mt-4 min-h-10 px-4 rounded-full border border-navy/20 text-sm font-semibold text-navy hover:bg-sky-tint-light">Clear search and filters</button>
        </div>
      )}

      <div className="mt-4 space-y-2.5">
        {sections.map(([section, list]) => (
          <Section
            key={section}
            section={section}
            list={list}
            all={products.filter(p => p.section === section)}
            open={isOpen(section)}
            onToggle={() => setOpened(o => ({ ...o, [section]: !isOpen(section) }))}
            canEdit={canEdit}
            selected={selected}
            saving={saving}
            onTick={tick}
            onTickSection={tickSection}
            onQuickSet={quickSet}
            onEdit={setEditing}
            onSectionSaved={sectionSaved}
          />
        ))}
      </div>

      {canEdit && <BulkBar chosen={chosen} busy={bulkBusy} onSet={bulkSet} onPriced={bulkSaved} onClear={() => setSelected(new Set())} />}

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

/** Search, pages and stock filters, staying under the top bar while the list scrolls (with a soft edge once it does). */
function Toolbar({ children }: { children: React.ReactNode }) {
  const marker = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const el = marker.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting), { rootMargin: '-65px 0px 0px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <>
      <div ref={marker} aria-hidden="true" />
      <div
        className={`sticky top-16 z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3 bg-[#f5f8fc] transition-shadow duration-300 ${stuck ? 'shadow-[0_8px_18px_-14px_rgba(28,43,75,0.45)]' : ''}`}
      >
        {children}
      </div>
    </>
  );
}

type SectionProps = {
  section: string;
  /** The products shown (after the filters). */
  list: AdminProduct[];
  /** Every product in the section ("Price for all" changes them all, even ones the filters leave out). */
  all: AdminProduct[];
  open: boolean;
  onToggle: () => void;
  canEdit: boolean;
  selected: Set<string>;
  saving: string | null;
  onTick: (p: AdminProduct, list: AdminProduct[], shift: boolean) => void;
  onTickSection: (list: AdminProduct[], on: boolean) => void;
  onQuickSet: (p: AdminProduct, fields: Partial<AdminProduct>) => void;
  onEdit: (p: AdminProduct) => void;
  onSectionSaved: (updated: AdminProduct[], section: string) => void;
};

/** One section: a header that folds it open or closed, then its product table. */
function Section({ section, list, all, open, onToggle, canEdit, selected, saving, onTick, onTickSection, onQuickSet, onEdit, onSectionSaved }: SectionProps) {
  // The rows are only made once the section is first opened (hundreds of rows otherwise), then kept so closing slides
  const [shown, setShown] = useState(open);
  useEffect(() => { if (open) setShown(true); }, [open]);

  const ticked = list.filter(p => selected.has(p.id)).length;
  const sold = list.filter(p => p.sold_out).length;
  const builder = list[0].builder_category ? `In the builder: ${list[0].builder_category}` : 'Not in the builder';
  const bodyId = `section-${section.replace(/\W+/g, '-')}`;
  // A few of the section's photos on its folded row
  const covers = list.slice(0, 4);

  return (
    <section className={`rounded-2xl border bg-white transition-[border-color,box-shadow] duration-200 ${open ? 'border-navy/15 shadow-[0_4px_14px_-8px_rgba(28,43,75,0.18)]' : 'border-navy/10'}`}>
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-3 sm:px-4 py-3 rounded-2xl ${open ? 'rounded-b-none' : ''}`}>
        {canEdit && (
          <Tick
            checked={ticked > 0 && ticked === list.length} mixed={ticked > 0 && ticked < list.length}
            onChange={on => onTickSection(list, on)} label={`Select all in ${section}`}
          />
        )}
        <button
          onClick={onToggle} aria-expanded={open} aria-controls={bodyId}
          className="group flex-1 min-w-0 flex items-center gap-3 text-left rounded-lg -my-1 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={`w-5 h-5 shrink-0 text-muted group-hover:text-navy transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${open ? 'rotate-90' : ''}`} aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
          <span className="flex shrink-0 w-[68px] sm:w-[140px]" aria-hidden="true">
            {covers.map((p, i) => (
              // eslint-disable-next-line @next/next/no-img-element -- Supabase thumbnails, already small
              <img
                key={p.id} src={thumbUrl(fileOf(p))} alt="" loading="lazy"
                style={{ zIndex: covers.length - i, '--k': i } as React.CSSProperties}
                className={`${i >= 2 ? 'hidden sm:block' : ''} ${i ? '-ml-3' : ''} relative w-10 h-10 sm:w-11 sm:h-11 rounded-xl object-contain bg-sky-tint-light ring-2 ring-white transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-[calc(var(--k)*5px)]`}
              />
            ))}
          </span>
          <span className="min-w-0">
            <span className="flex items-baseline gap-2">
              <span className="font-bold text-navy truncate group-hover:text-accent-blue transition-colors">{section}</span>
              <span className="shrink-0 text-sm text-muted tabular-nums">{list.length}</span>
            </span>
            <span className="block text-sm text-muted truncate">
              {sold > 0 ? <span className="text-danger font-medium">{sold} sold out</span> : 'All in stock'}
              <span className="mx-1.5 text-navy/25">·</span>
              {builder}
            </span>
          </span>
        </button>
        {canEdit
          ? <div className={`${open ? 'flex' : 'hidden'} sm:flex basis-full sm:basis-auto has-[form]:basis-full justify-end`}><SectionPrice section={section} all={all} onSaved={onSectionSaved} /></div>
          : <span className="hidden sm:block text-sm text-muted tabular-nums">{priceText(all)}</span>}
      </div>

      <div id={bodyId} className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div className="min-h-0 overflow-hidden" inert={!open}>
          {shown && (
            <div className="border-t border-navy/10">
              <div className={`grid ${canEdit ? COLS_EDIT : COLS_VIEW} items-center gap-x-2 sm:gap-x-3 px-3 sm:px-4 py-2 bg-sky-tint-light/60 text-[11px] sm:text-xs font-semibold text-muted leading-tight`} aria-hidden="true">
                {canEdit && <span />}
                <span />
                <span>Product</span>
                <span className="hidden sm:block">Price</span>
                <span className="text-center">Sold out</span>
                {canEdit && <span />}
              </div>
              <ul className="divide-y divide-navy/[0.07]">
                {list.map((p, i) => (
                  <Row
                    key={p.id} p={p} index={i} list={list} animate={open} canEdit={canEdit}
                    ticked={selected.has(p.id)} busy={saving === p.id}
                    onTick={onTick} onQuickSet={onQuickSet} onEdit={onEdit}
                  />
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

const priceText = (all: AdminProduct[]) => {
  const prices = [...new Set(all.map(p => p.price_aed))];
  const sales = [...new Set(all.map(p => saleOf(p)?.price ?? null))];
  const price = prices.length === 1 ? money(prices[0]) : 'Mixed prices';
  if (sales.length === 1 && sales[0] === null) return price;
  if (sales.length === 1) return `${price} → ${money(sales[0])} on sale`;
  return `${price}, some on sale`;
};

/** A product's price, and its sale (on now, or coming) with the old price crossed out. */
function Price({ p }: { p: AdminProduct }) {
  const sale = saleOf(p);
  if (!sale) return <>{money(p.price_aed)}</>;
  return (
    <span className="admin-note-in inline-flex flex-wrap items-baseline gap-x-1.5">
      <s className="text-muted">{Number(p.price_aed).toFixed(2)}</s>
      <span className="font-semibold text-[#c2306f]">{money(sale.price)}</span>
      <span className="basis-full text-xs font-medium text-[#c2306f]">{sale.started ? `Sale until ${shortDay(sale.until)}` : `Sale ${shortDay(sale.from)} – ${shortDay(sale.until)}`}</span>
    </span>
  );
}

function Row({ p, index, list, animate, canEdit, ticked, busy, onTick, onQuickSet, onEdit }: {
  p: AdminProduct; index: number; list: AdminProduct[]; animate: boolean; canEdit: boolean; ticked: boolean; busy: boolean;
  onTick: SectionProps['onTick']; onQuickSet: SectionProps['onQuickSet']; onEdit: SectionProps['onEdit'];
}) {
  const necklace = p.category === 'necklaces' ? necklaceSoldOutText(p.sold_out_options) : null;

  return (
    <li
      className={`${animate ? 'admin-row-in' : ''} grid ${canEdit ? COLS_EDIT : COLS_VIEW} items-center gap-x-2 sm:gap-x-3 px-3 sm:px-4 py-2 transition-colors ${ticked ? 'bg-sky-tint-light' : 'hover:bg-[#f7fafd]'}`}
      style={{ '--i': index } as React.CSSProperties}
    >
      {canEdit && (
        <Tick checked={ticked} onChange={(_, shift) => onTick(p, list, shift)} label={`Select ${p.name}`} />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- Supabase thumbnails, already small */}
      <img src={thumbUrl(fileOf(p))} alt="" loading="lazy" className="w-9 h-9 sm:w-12 sm:h-12 object-contain rounded-lg bg-sky-tint-light/60" />
      <div className="min-w-0">
        {canEdit
          ? <button onClick={() => onEdit(p)} className="block max-w-full text-left text-[15px] sm:text-base font-semibold leading-snug text-navy hover:text-accent-blue hover:underline underline-offset-2 decoration-accent-blue/40 focus-visible:outline-none focus-visible:underline">{p.name}</button>
          : <p className="font-semibold leading-snug text-navy">{p.name}</p>}
        <p className="text-sm text-muted tabular-nums sm:hidden"><Price p={p} /></p>
        {necklace && <p className="text-xs font-semibold text-danger">{necklace}</p>}
      </div>
      <span className="hidden sm:block text-sm text-navy tabular-nums"><Price p={p} /></span>
      <span className="grid place-items-center">
        <Switch on={p.sold_out} tone="danger" disabled={!canEdit || busy} label={`Sold out: ${p.name}`} onChange={on => onQuickSet(p, { sold_out: on })} />
      </span>
      {canEdit && (
        <button onClick={() => onEdit(p)} aria-label={`Edit ${p.name}`} className="lift justify-self-end h-8 w-8 sm:w-auto sm:px-3.5 grid sm:inline-flex place-items-center rounded-full border border-navy/20 text-sm font-semibold text-navy hover:bg-sky-tint-light">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 sm:hidden" aria-hidden="true">
            <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" />
          </svg>
          <span className="hidden sm:inline">Edit</span>
        </button>
      )}
    </li>
  );
}

/** A small on/off switch for the table (its name is read out, not shown: the column says it). */
function Switch({ on, onChange, label, disabled, tone = 'blue' }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean; tone?: 'blue' | 'danger' }) {
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className={`relative inline-flex shrink-0 w-9 h-5 sm:w-11 sm:h-6 rounded-full transition-colors duration-200 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue focus-visible:ring-offset-2 ${on ? (tone === 'danger' ? 'bg-danger' : 'bg-accent-blue') : 'bg-navy/20 enabled:hover:bg-navy/30'}`}
    >
      <span className={`absolute top-0.5 left-0.5 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white shadow-[0_1px_2px_rgba(15,42,79,0.3)] transition-transform duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)] ${on ? 'translate-x-4 sm:translate-x-5' : ''}`} />
    </button>
  );
}

/** A tick box; `mixed` shows a dash (some of a section ticked). Tells whether Shift was held (to tick a range). */
function Tick({ checked, mixed = false, onChange, label }: { checked: boolean; mixed?: boolean; onChange: (on: boolean, shift: boolean) => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = mixed; }, [mixed]);
  return (
    <input
      ref={ref} type="checkbox" checked={checked} aria-label={label}
      onChange={() => {}}
      onClick={e => onChange(!checked, e.shiftKey)}
      className="w-[18px] h-[18px] shrink-0 cursor-pointer accent-navy rounded"
    />
  );
}

/** Slides up from the bottom while products are ticked: change them all at once. */
function BulkBar({ chosen, busy, onSet, onPriced, onClear }: {
  chosen: AdminProduct[]; busy: boolean;
  onSet: (fields: { sold_out: boolean }, verb: string) => void;
  onPriced: (updated: AdminProduct[]) => void;
  onClear: () => void;
}) {
  const count = chosen.length;
  // Keeps the last number while sliding away
  const last = useRef(count);
  if (count) last.current = count;
  const open = count > 0;
  const [pricing, setPricing] = useState<'price' | 'sale' | null>(null);
  useEffect(() => { if (!open) setPricing(null); }, [open]);
  const btn = 'min-h-10 px-3 sm:px-4 rounded-full text-sm font-semibold transition-colors disabled:opacity-50';

  return (
    <div
      className={`fixed inset-x-3 sm:inset-x-6 lg:left-[calc(16rem+1.5rem)] bottom-3 sm:bottom-5 z-40 transition-[translate,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${open ? 'translate-y-0 opacity-100' : 'translate-y-[140%] opacity-0 pointer-events-none'}`}
      role="region" aria-label="Change the selected products" inert={!open}
    >
      <div className="mx-auto max-w-3xl rounded-2xl bg-navy text-white p-2 sm:pl-5 shadow-[0_14px_34px_-10px_rgba(15,42,79,0.55)] flex flex-wrap items-center gap-2">
        <p className="mr-auto pl-2 sm:pl-0 text-sm font-semibold tabular-nums" aria-live="polite">
          <span key={last.current} className="admin-count inline-block">{last.current}</span> selected
        </p>
        <button onClick={onClear} disabled={busy} hidden={!!pricing} className={`${btn} sm:order-last text-white/75 hover:text-white hover:bg-white/10 inline-flex items-center gap-1.5`}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" className="w-4 h-4" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          Clear
        </button>
        {pricing ? (
          <div className="basis-full px-1 pb-1">
            <PriceForm
              key={pricing} dark focus={pricing}
              products={chosen} label={`${last.current} for`} title={`Change ${plural(count, 'product')}?`}
              send={body => api('POST', '/api/admin/products/bulk', { ids: chosen.map(p => p.id), ...body })}
              onSaved={updated => { setPricing(null); onPriced(updated); }}
              onCancel={() => setPricing(null)}
            />
          </div>
        ) : (
          <div className="basis-full sm:basis-auto grid grid-cols-2 sm:flex gap-1.5">
            <button onClick={() => setPricing('price')} disabled={busy} className={`${btn} bg-white/10 hover:bg-white/20`}>Set price</button>
            <button onClick={() => setPricing('sale')} disabled={busy} className={`${btn} bg-white/10 hover:bg-[#c2306f]`}>Put on sale</button>
            <button onClick={() => onSet({ sold_out: true }, 'Mark as sold out')} disabled={busy} className={`${btn} bg-white/10 hover:bg-danger`}>Mark sold out</button>
            <button onClick={() => onSet({ sold_out: false }, 'Mark as in stock')} disabled={busy} className={`${btn} bg-pastel-blue text-navy hover:bg-white`}>{busy ? 'Saving…' : 'Mark in stock'}</button>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * "Price for all" in a section's header: one price and/or one sale for every
 * product in the section. Single products can still be changed with Edit.
 */
function SectionPrice({ section, all, onSaved }: { section: string; all: AdminProduct[]; onSaved: (updated: AdminProduct[], section: string) => void }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <div className="flex items-center gap-3 text-sm">
        <span className="text-muted tabular-nums">{priceText(all)}</span>
        <button onClick={() => setOpen(true)} className="lift min-h-9 px-4 rounded-full border border-navy/20 bg-white font-semibold text-navy hover:bg-sky-tint-light">Price for all</button>
      </div>
    );
  }
  return (
    <PriceForm
      products={all} label={`All ${all.length} for`} title={`Change all ${all.length} in “${section}”?`}
      send={body => api('POST', '/api/admin/products/section-price', { section, ...body })}
      onSaved={updated => { setOpen(false); onSaved(updated, section); }}
      onCancel={() => setOpen(false)}
    />
  );
}

/**
 * One price and/or one sale (with its days) for several products: a section's
 * "Price for all", or the ticked ones in the bar. An empty price keeps each
 * one's own; an empty sale ends theirs.
 */
function PriceForm({ products, label, title, send, onSaved, onCancel, dark = false, focus = 'price' }: {
  products: AdminProduct[]; label: string; title: string;
  send: (body: Record<string, unknown>) => Promise<ApiResult>;
  onSaved: (updated: AdminProduct[]) => void; onCancel: () => void;
  dark?: boolean; focus?: 'price' | 'sale';
}) {
  const prices = [...new Set(products.map(p => p.price_aed))];
  const sales = [...new Set(products.map(p => saleOf(p)?.price ?? null))];
  // The products' own sale days, else the sale on in the shop, else this week
  const withSale = products.find(p => saleOf(p));
  const [price, setPrice] = useState(prices.length === 1 ? String(prices[0]) : '');
  const [sale, setSale] = useState(sales.length === 1 && sales[0] !== null ? String(sales[0]) : '');
  const [from, setFrom] = useState(withSale?.sale_starts_at ? firstDayOf(withSale.sale_starts_at) : today());
  const [until, setUntil] = useState(withSale?.sale_ends_at ? lastDayOf(withSale.sale_ends_at) : daysAfter(today(), 6));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(price), s = Number(sale);
    if (price.trim() !== '' && (!Number.isFinite(n) || n < 0)) return setError('Please enter a price (0 or more), or leave it empty to keep each one’s price.');
    if (sale.trim() !== '' && (!Number.isFinite(s) || s < 0)) return setError('Please enter a sale price (0 or more), or leave it empty for no sale.');
    if (sale.trim() !== '' && price.trim() !== '' && !(s < n)) return setError('The sale price has to be lower than the price.');
    if (sale.trim() !== '' && (!from || !until || until < from)) return setError('Please pick the sale’s first and last day.');
    const hadSale = sales.some(x => x !== null);
    const what = [
      price.trim() !== '' && `cost ${money(n)}`,
      sale.trim() !== '' ? `go on sale for ${money(s)} from ${shortDay(from)} to the end of ${shortDay(until)}` : hadSale && 'have no sale',
    ].filter(Boolean).join(' and ');
    if (!what) return setError('Nothing to change.');
    if (!(await askConfirm({ title, text: `They will ${what}.`, yes: 'Save', no: 'Cancel' }))) return;
    setBusy(true);
    setError(null);
    const d = await send({
      ...(price.trim() !== '' ? { price_aed: n } : {}),
      ...(sale.trim() !== '' ? { sale_price_aed: s, sale_from: from, sale_until: until } : hadSale ? { sale_price_aed: '' } : {}),
    });
    setBusy(false);
    if (!d.success) return setError(d.error ?? 'Could not save. Please try again.');
    onSaved(d.products as AdminProduct[]);
  };

  const small = 'min-h-9 px-2.5 border-2 border-navy/25 rounded-lg text-base text-navy outline-none focus:border-accent-blue bg-white';
  const text = dark ? 'text-white' : 'text-navy';
  return (
    <form onSubmit={save} className={`admin-note-in w-full flex flex-wrap items-center justify-end gap-x-3 gap-y-2 pt-1 text-sm ${text}`}>
      <label className="flex items-center gap-2 font-semibold">
        {label}
        <input
          autoFocus={focus === 'price'} onFocus={e => e.target.select()} type="number" inputMode="decimal" min="0" step="0.01" value={price} onChange={e => setPrice(e.target.value)}
          placeholder="keep" className={`w-24 ${small}`} aria-label="Price (empty keeps each one’s price)"
        />
        AED
      </label>
      <label className="flex items-center gap-2 font-semibold">
        Sale
        <input
          autoFocus={focus === 'sale'} onFocus={e => e.target.select()} type="number" inputMode="decimal" min="0" step="0.01" value={sale} onChange={e => setSale(e.target.value)}
          placeholder="none" className={`w-24 ${small}`} aria-label="Sale price (empty = no sale)"
        />
        AED
      </label>
      {sale.trim() !== '' && (
        <span className="admin-note-in flex items-center gap-2 font-semibold">
          <input type="date" value={from} onChange={e => setFrom(e.target.value)} className={`w-[9.5rem] ${small}`} aria-label="Sale starts" />
          to
          <input type="date" min={from} value={until} onChange={e => setUntil(e.target.value)} className={`w-[9.5rem] ${small}`} aria-label="Last day of the sale" />
        </span>
      )}
      <span className="flex items-center gap-1">
        <button type="submit" disabled={busy} className={`min-h-9 px-4 rounded-full font-bold disabled:opacity-60 ${dark ? 'bg-pastel-blue text-navy hover:bg-white' : 'bg-navy text-white hover:bg-pastel-blue hover:text-navy'}`}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" disabled={busy} onClick={onCancel} className={`min-h-9 px-3 rounded-full font-semibold ${dark ? 'text-white/80 hover:bg-white/10 hover:text-white' : 'text-navy hover:bg-sky-tint-light'}`}>Cancel</button>
      </span>
      {error && <p role="alert" className={`basis-full text-right font-medium ${dark ? 'text-[#ffb4c8]' : 'text-danger'}`}>{error}</p>}
    </form>
  );
}
