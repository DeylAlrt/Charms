"use client";

import { useEffect, useState } from 'react';
import { api, INPUT, LABEL, Note, PRIMARY, Toggle, useCanEdit } from './adminUi';

type Promo = {
  code: string;
  percent_off: number;
  min_spend_aed: number | null;
  first_order_only: boolean;
  expires_at: string | null;
  max_uses: number | null;
  times_used: number;
  is_active: boolean;
};

/** "2027-01-31T19:59:59+00:00" → "2027-01-31" (UAE date) */
const dateOf = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' }) : '');

const EMPTY = { code: '', percent_off: '', min_spend_aed: '', first_order_only: false, max_uses: '', expires_at: '' };

/** The promo codes: add, switch on/off, and change their discount, minimum spend, limit and end date. */
export default function PromosTab() {
  const [promos, setPromos] = useState<Promo[] | null>(null);
  const [note, setNote] = useState<{ text: string; type: 'error' | 'ok' } | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const canEdit = useCanEdit();

  useEffect(() => {
    api('GET', '/api/admin/promos').then(d => {
      if (d.success) setPromos(d.promos as Promo[]);
      else setNote({ text: d.error ?? 'Could not load the promo codes.', type: 'error' });
    });
  }, []);

  const update = async (promo: Promo, fields: Record<string, unknown>) => {
    const d = await api('PATCH', '/api/admin/promos', { code: promo.code, ...fields });
    if (d.success) {
      setPromos(list => list?.map(p => (p.code === promo.code ? d.promo as Promo : p)) ?? null);
      setNote({ text: `Saved ${promo.code}.`, type: 'ok' });
    } else setNote({ text: d.error ?? 'Could not save.', type: 'error' });
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const d = await api('POST', '/api/admin/promos', form);
    setBusy(false);
    if (d.success) {
      setPromos(list => [d.promo as Promo, ...(list ?? [])]);
      setForm(EMPTY);
      setNote({ text: `Added ${(d.promo as Promo).code}.`, type: 'ok' });
    } else setNote({ text: d.error ?? 'Could not add the code.', type: 'error' });
  };

  return (
    <div className="space-y-4">
      {canEdit && <form onSubmit={add} className="bg-white rounded-2xl border border-navy/10 shadow-[0_1px_3px_rgba(28,43,75,0.05)] p-4 space-y-3">
        <h2 className="font-bold text-navy">Add a promo code</h2>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <label className="block">
            <span className={LABEL}>Code</span>
            <input required value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase().replace(/\s/g, '') })} className={`${INPUT} uppercase`} maxLength={30} placeholder="SUMMER10" />
          </label>
          <label className="block">
            <span className={LABEL}>% off the items</span>
            <input required type="number" min="1" max="100" step="0.01" value={form.percent_off} onChange={e => setForm({ ...form, percent_off: e.target.value })} className={INPUT} />
          </label>
          <label className="block">
            <span className={LABEL}>Min. spend, AED <span className="font-normal text-muted">(empty = none)</span></span>
            <input type="number" min="1" step="0.01" value={form.min_spend_aed} onChange={e => setForm({ ...form, min_spend_aed: e.target.value })} className={INPUT} />
          </label>
          <label className="block">
            <span className={LABEL}>Max uses <span className="font-normal text-muted">(empty = any)</span></span>
            <input type="number" min="1" step="1" value={form.max_uses} onChange={e => setForm({ ...form, max_uses: e.target.value })} className={INPUT} />
          </label>
          <label className="block">
            <span className={LABEL}>Last day <span className="font-normal text-muted">(empty = never ends)</span></span>
            <input type="date" value={form.expires_at} onChange={e => setForm({ ...form, expires_at: e.target.value })} className={INPUT} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-4 justify-between">
          <Toggle label="First order only" on={form.first_order_only} onChange={on => setForm({ ...form, first_order_only: on })} />
          <button disabled={busy} className={PRIMARY}>{busy ? 'Adding…' : 'Add code'}</button>
        </div>
      </form>}

      <Note note={note} />

      {!promos ? <p className="text-muted">Loading promo codes…</p> : (
        <ul className="space-y-2">
          {promos.map(p => <PromoRow key={p.code} promo={p} onSave={canEdit ? fields => update(p, fields) : null} />)}
        </ul>
      )}
    </div>
  );
}

/** A code's row. Without onSave (view-only users), its fields can't be changed. */
function PromoRow({ promo: p, onSave }: { promo: Promo; onSave: ((fields: Record<string, unknown>) => void) | null }) {
  const [percent, setPercent] = useState(String(p.percent_off));
  const minOf = p.min_spend_aed == null ? '' : String(Number(p.min_spend_aed));
  const [minSpend, setMinSpend] = useState(minOf);
  const [maxUses, setMaxUses] = useState(p.max_uses == null ? '' : String(p.max_uses));
  const [ends, setEnds] = useState(dateOf(p.expires_at));
  const changed = percent !== String(p.percent_off) || minSpend !== minOf || maxUses !== (p.max_uses == null ? '' : String(p.max_uses)) || ends !== dateOf(p.expires_at);
  const expired = p.expires_at && new Date(p.expires_at) < new Date();
  const usedUp = p.max_uses != null && p.times_used >= p.max_uses;

  return (
    <li className={`bg-white rounded-2xl border border-navy/10 ${p.is_active ? '' : 'opacity-70'}`}>
      <fieldset disabled={!onSave} className="min-w-0 px-4 py-3 flex flex-wrap items-end gap-3">
      <div className="min-w-36 mr-auto">
        <p className="font-mono font-bold text-lg text-navy">{p.code}</p>
        <p className="text-sm text-muted">
          Used {p.times_used}× · once per customer{p.first_order_only ? ' · first order only' : ''}
          {expired && <span className="text-danger"> · ended</span>}
          {usedUp && <span className="text-danger"> · used up</span>}
        </p>
      </div>
      <label className="block w-24"><span className="block text-xs font-semibold text-muted mb-0.5">% off</span>
        <input type="number" min="1" max="100" step="0.01" value={percent} onChange={e => setPercent(e.target.value)} className={INPUT} />
      </label>
      <label className="block w-28"><span className="block text-xs font-semibold text-muted mb-0.5">Min. spend, AED</span>
        <input type="number" min="1" step="0.01" value={minSpend} onChange={e => setMinSpend(e.target.value)} className={INPUT} placeholder="none" />
      </label>
      <label className="block w-24"><span className="block text-xs font-semibold text-muted mb-0.5">Max uses</span>
        <input type="number" min="1" step="1" value={maxUses} onChange={e => setMaxUses(e.target.value)} className={INPUT} placeholder="any" />
      </label>
      <label className="block w-40"><span className="block text-xs font-semibold text-muted mb-0.5">Last day</span>
        <input type="date" value={ends} onChange={e => setEnds(e.target.value)} className={INPUT} />
      </label>
      {changed && onSave && (
        <button onClick={() => onSave({ percent_off: percent, min_spend_aed: minSpend, max_uses: maxUses, expires_at: ends })} className="min-h-11 px-4 rounded-full bg-navy text-white text-sm font-bold">Save</button>
      )}
      <div className="min-h-11 flex items-center">
        <Toggle label="On" on={p.is_active} disabled={!onSave} onChange={on => onSave?.({ is_active: on })} />
      </div>
      </fieldset>
    </li>
  );
}
