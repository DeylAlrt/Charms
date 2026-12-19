"use client";

import { useEffect, useRef, useState } from 'react';
import { SUPABASE_URL } from '@/lib/supabaseConfig';
import { api, INPUT, LABEL, Note, PRIMARY, SECONDARY, useCanEdit } from './adminUi';
import { PICTURE_ERROR, put, readPicture } from './pictures';

type Popup = {
  id: string;
  event_name: string | null;  // "Spot Camp 2026", if it has a name of its own
  place: string;
  address: string;
  map_url: string | null;  // a Google Maps link, or none (then the map searches the address)
  starts_on: string;  // YYYY-MM-DD
  ends_on: string;
  opens_at: string;   // HH:MM
  closes_at: string;
  photo_path: string | null;  // photos/<random>.jpg in the "popups" bucket
};

type Form = Omit<Popup, 'id' | 'photo_path' | 'event_name' | 'map_url'> & { event_name: string; map_url: string };
const EMPTY: Form = { event_name: '', place: '', address: '', map_url: '', starts_on: '', ends_on: '', opens_at: '', closes_at: '' };

/** Today in the UAE, "2026-12-19" (pop-ups leave the site the day after their last day). */
const todayInUae = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' });

const dayOf = (ymd: string) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(y, m - 1, d); };
const fmt = (ymd: string, opts: Intl.DateTimeFormatOptions) => dayOf(ymd).toLocaleDateString('en-GB', opts);

/** "Sat 12 Dec" or "Sat 12 – Mon 14 Dec" (with the year when it isn't this year's). */
function datesOf(p: Popup) {
  const thisYear = String(new Date().getFullYear());
  const year = p.ends_on.slice(0, 4) !== thisYear;
  // "Sat 9 Jan 2027" (put together by hand: en-GB adds a comma before the day when there's a year)
  const name = (ymd: string, month: boolean, withYear: boolean) =>
    [fmt(ymd, { weekday: 'short' }), dayOf(ymd).getDate(), month && fmt(ymd, { month: 'short' }), withYear && ymd.slice(0, 4)].filter(Boolean).join(' ');
  if (p.starts_on === p.ends_on) return name(p.starts_on, true, year);
  const sameMonth = p.starts_on.slice(0, 7) === p.ends_on.slice(0, 7);
  return `${name(p.starts_on, !sameMonth, false)} – ${name(p.ends_on, true, year)}`;
}

/** "11:00" → "11am", "16:30" → "4:30pm" */
function timeOf(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`;
}

/** What the main site calls it: the event's name, or else the place. */
const nameOf = (p: Popup) => p.event_name || p.place;

/** Soonest first */
const sorted = (list: Popup[]) => [...list].sort((a, b) => (a.starts_on + a.opens_at).localeCompare(b.starts_on + b.opens_at));

const photoUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/popups/${path}`;

/** Its Google Maps link, or else a search for the place and address. */
const mapLink = (p: Pick<Popup, 'place' | 'address' | 'map_url'>) => p.map_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.place}, ${p.address}`)}`;

/** The shop's pop-ups: add, change and remove them. Upcoming first; finished ones fold away under Past. */
export default function PopupsTab() {
  const [popups, setPopups] = useState<Popup[] | null>(null);
  const [note, setNote] = useState<{ text: string; type: 'error' | 'ok' } | null>(null);
  // null: no form; 'new': adding; an id: changing that pop-up
  const [editing, setEditing] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);
  const canEdit = useCanEdit();

  useEffect(() => {
    api('GET', '/api/admin/popups').then(d => {
      if (d.success) setPopups(sorted(d.popups as Popup[]));
      else setNote({ text: d.error ?? 'Could not load the pop-ups.', type: 'error' });
    });
  }, []);

  // "Saved" notes go after a few seconds; problems stay
  useEffect(() => {
    if (note?.type !== 'ok') return;
    const t = setTimeout(() => setNote(null), 6000);
    return () => clearTimeout(t);
  }, [note]);

  const saved = (popup: Popup, added: boolean) => {
    setPopups(list => sorted(added ? [...(list ?? []), popup] : (list ?? []).map(p => (p.id === popup.id ? popup : p))));
    setEditing(null);
    setNote({ text: `${added ? 'Added' : 'Saved'} ${nameOf(popup)}. The main site shows it within a minute.`, type: 'ok' });
  };

  const remove = async (p: Popup) => {
    if (!confirm(`Delete ${p.event_name ? `${p.event_name} at ${p.place}` : `the pop-up at ${p.place}`} on ${datesOf(p)}?`)) return;
    const d = await api('DELETE', '/api/admin/popups', { id: p.id });
    if (d.success) {
      setPopups(list => list?.filter(x => x.id !== p.id) ?? null);
      if (editing === p.id) setEditing(null);
      setNote({ text: `Deleted ${nameOf(p)}.`, type: 'ok' });
    } else setNote({ text: d.error ?? 'Could not delete it.', type: 'error' });
  };

  const today = todayInUae();
  const upcoming = popups?.filter(p => p.ends_on >= today) ?? [];
  const past = popups?.filter(p => p.ends_on < today).reverse() ?? [];

  return (
    <div className="space-y-4">
      {canEdit && (
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={() => setEditing(editing === 'new' ? null : 'new')} aria-expanded={editing === 'new'} className={`${PRIMARY} inline-flex items-center gap-2`}>
            <svg viewBox="0 0 24 24" className={`w-4 h-4 transition-transform duration-300 ${editing === 'new' ? 'rotate-45' : ''}`} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
            {editing === 'new' ? 'Close' : 'Add pop-up'}
          </button>
        </div>
      )}

      <Unfold open={editing === 'new'}>
        <PopupForm key={editing === 'new' ? 'open' : 'closed'} onSaved={p => saved(p, true)} onCancel={() => setEditing(null)} />
      </Unfold>

      {note && <div key={note.text} className="admin-note-in"><Note note={note} /></div>}

      {!popups ? (
        <div className="space-y-2" aria-busy="true">{[0, 1, 2].map(i => <div key={i} className="sk h-[84px] rounded-2xl" />)}</div>
      ) : (
        <>
          <section aria-labelledby="popupsUpcoming">
            <h2 id="popupsUpcoming" className="mb-2 text-sm font-bold text-navy">Coming up <span className="font-semibold text-muted">{upcoming.length}</span></h2>
            {upcoming.length ? (
              <ul className="space-y-2">
                {upcoming.map((p, i) => (
                  <PopupRow key={p.id} popup={p} index={i} today={today} editing={editing === p.id} canEdit={canEdit}
                    onEdit={() => setEditing(editing === p.id ? null : p.id)} onDelete={() => remove(p)} onSaved={x => saved(x, false)} onCancel={() => setEditing(null)} />
                ))}
              </ul>
            ) : (
              <div className="admin-row-in rounded-2xl border border-navy/10 bg-white px-6 py-10 text-center">
                <p className="font-semibold text-navy">No pop-ups coming up</p>
                <p className="mt-1 text-sm text-muted">{canEdit ? 'Add one and it shows on the main site’s Pop-ups page and homepage.' : 'When one is added, it shows here.'}</p>
              </div>
            )}
          </section>

          {past.length > 0 && (
            <section>
              <button onClick={() => setShowPast(s => !s)} aria-expanded={showPast} className="group inline-flex items-center gap-2 min-h-10 rounded-lg pr-2 text-sm font-bold text-navy hover:text-accent-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue">
                <svg viewBox="0 0 24 24" className={`w-4 h-4 transition-transform duration-300 ${showPast ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
                Past <span className="font-semibold text-muted">{past.length}</span>
              </button>
              <Unfold open={showPast}>
                <ul className="mt-2 space-y-2">
                  {showPast && past.map((p, i) => (
                    <PopupRow key={p.id} popup={p} index={i} today={today} past editing={editing === p.id} canEdit={canEdit}
                      onEdit={() => setEditing(editing === p.id ? null : p.id)} onDelete={() => remove(p)} onSaved={x => saved(x, false)} onCancel={() => setEditing(null)} />
                  ))}
                </ul>
              </Unfold>
            </section>
          )}
        </>
      )}
    </div>
  );
}

/** Opens and closes its content by sliding its height (0fr → 1fr). */
function Unfold({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div inert={!open} className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

/** One pop-up: a calendar-page date, where, when, and its map link. Edit opens the form under it. */
function PopupRow({ popup: p, index, today, past, editing, canEdit, onEdit, onDelete, onSaved, onCancel }: {
  popup: Popup; index: number; today: string; past?: boolean; editing: boolean; canEdit: boolean;
  onEdit: () => void; onDelete: () => void; onSaved: (p: Popup) => void; onCancel: () => void;
}) {
  const onNow = !past && p.starts_on <= today;
  const days = Math.round((dayOf(p.ends_on).getTime() - dayOf(p.starts_on).getTime()) / 86400000) + 1;

  return (
    <li style={{ '--i': index } as React.CSSProperties} className={`admin-row-in rounded-2xl border bg-white transition-[border-color,box-shadow] duration-200 ${editing ? 'border-navy/15 shadow-[0_4px_14px_-8px_rgba(28,43,75,0.18)]' : 'border-navy/10'} ${past ? 'opacity-75' : ''}`}>
      <div className="flex items-center gap-3 sm:gap-4 p-3 sm:p-4">
        {/* Like a page torn off a calendar */}
        <div className={`w-14 sm:w-16 shrink-0 overflow-hidden rounded-xl text-center ${past ? 'bg-navy/5' : 'bg-sky-tint-light'}`} aria-hidden="true">
          <p className={`py-0.5 text-[11px] font-bold uppercase tracking-wide ${past ? 'bg-navy/30 text-white' : 'bg-navy text-white'}`}>{fmt(p.starts_on, { month: 'short' })}</p>
          <p className="py-1 text-xl sm:text-2xl font-bold leading-tight text-navy">{dayOf(p.starts_on).getDate()}</p>
        </div>

        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 font-bold text-navy">
            <span className="min-w-0 break-words">{nameOf(p)}</span>
            {onNow && <span className="rounded-full bg-success/10 px-2 py-0.5 text-xs font-bold text-success">On now</span>}
          </p>
          <p className="text-sm text-navy">{datesOf(p)}{days > 1 ? ` (${days} days)` : ''} · <span className="whitespace-nowrap">{timeOf(p.opens_at)}–{timeOf(p.closes_at)}</span></p>
          <p className="text-sm text-muted truncate">
            {p.event_name && <>{p.place}, </>}{p.address}
            <a href={mapLink(p)} target="_blank" rel="noopener noreferrer" className="ml-2 font-semibold text-accent-blue hover:underline">Map</a>
          </p>
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element -- the photo in Supabase Storage, already small */}
        {p.photo_path && <img src={photoUrl(p.photo_path)} alt="" loading="lazy" className="hidden sm:block w-16 h-12 shrink-0 rounded-lg object-cover bg-sky-tint-light" />}

        {canEdit && (
          <div className="flex shrink-0 items-center gap-1">
            <button onClick={onEdit} aria-expanded={editing} aria-label={`Edit ${nameOf(p)}`} className="min-h-10 px-3 rounded-full text-sm font-semibold text-navy hover:bg-sky-tint-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue">
              <span className="hidden sm:inline">{editing ? 'Close' : 'Edit'}</span>
              <svg viewBox="0 0 24 24" className="sm:hidden w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></svg>
            </button>
            <button onClick={onDelete} aria-label={`Delete ${nameOf(p)}`} title="Delete" className="w-10 h-10 grid place-items-center rounded-full text-navy/60 hover:bg-danger/10 hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger">
              <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
            </button>
          </div>
        )}
      </div>

      {canEdit && (
        <Unfold open={editing}>
          {editing && <div className="border-t border-navy/10 p-3 sm:p-4"><PopupForm popup={p} onSaved={onSaved} onCancel={onCancel} /></div>}
        </Unfold>
      )}
    </li>
  );
}

/** Adding a pop-up, or changing one (with `popup`). */
function PopupForm({ popup, onSaved, onCancel }: { popup?: Popup; onSaved: (p: Popup) => void; onCancel: () => void }) {
  const [form, setForm] = useState<Form>(popup ? { event_name: popup.event_name ?? '', place: popup.place, address: popup.address, map_url: popup.map_url ?? '', starts_on: popup.starts_on, ends_on: popup.ends_on, opens_at: popup.opens_at, closes_at: popup.closes_at } : EMPTY);
  // The photo: the one saved (path), a new one picked (blob, not uploaded until Save), or none
  const [photo, setPhoto] = useState<{ url: string; path: string | null; blob: Blob | null } | null>(popup?.photo_path ? { url: photoUrl(popup.photo_path), path: popup.photo_path, blob: null } : null);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState<string | false>(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);

  useEffect(() => { if (!popup) first.current?.focus({ preventScroll: true }); }, [popup]);

  const set = (field: keyof Form, value: string) => setForm(f => {
    const next = { ...f, [field]: value };
    // A new first day after the last one (or no last day yet) moves the last day with it
    if (field === 'starts_on' && value && (!f.ends_on || f.ends_on < value || f.ends_on === f.starts_on)) next.ends_on = value;
    return next;
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || reading) return;
    setError(null);
    let photo_path = photo?.path ?? null;
    let uploaded: string | null = null;
    if (photo?.blob) {
      setBusy('Uploading photo…');
      const link = await api('POST', '/api/admin/popups/upload');
      if (!link.success || !(await put(String(link.uploadUrl), photo.blob, 'image/jpeg'))) {
        setBusy(false);
        setError(link.error ?? 'The photo did not upload. Please check your connection and try again.');
        return;
      }
      photo_path = uploaded = String(link.path);
    }
    setBusy('Saving…');
    const body = { ...form, event_name: form.event_name.trim() || null, map_url: form.map_url.trim() || null, photo_path };
    const d = await api(popup ? 'PATCH' : 'POST', '/api/admin/popups', popup ? { id: popup.id, ...body } : body);
    setBusy(false);
    if (d.success) onSaved(d.popup as Popup);
    else {
      // Not saved: the photo just uploaded isn't needed
      if (uploaded) api('DELETE', '/api/admin/popups/upload', { paths: [uploaded] });
      setError(d.error ?? 'Could not save.');
    }
  };

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setReading(true);
    setError(null);
    try {
      const blob = await readPicture(file, 1600);
      setPhoto(old => { if (old?.blob) URL.revokeObjectURL(old.url); return { url: URL.createObjectURL(blob), path: null, blob }; });
    } catch {
      setError(PICTURE_ERROR);
    }
    setReading(false);
  };

  const dropPhoto = () => setPhoto(old => { if (old?.blob) URL.revokeObjectURL(old.url); return null; });

  const field = (name: keyof Form) => ({ value: form[name], onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(name, e.target.value) });

  return (
    <form onSubmit={submit} className={popup ? 'space-y-3' : 'rounded-2xl border border-navy/10 bg-white p-4 space-y-3'}>
      {!popup && <h2 className="font-bold text-navy">New pop-up</h2>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={LABEL}>Event name <span className="font-normal text-muted">(optional)</span></span>
          <input ref={first} maxLength={80} {...field('event_name')} placeholder="Spot Camp 2026" className={INPUT} autoComplete="off" />
        </label>
        <label className="block">
          <span className={LABEL}>Place</span>
          <input required maxLength={80} {...field('place')} className={INPUT} autoComplete="off" />
        </label>
        <label className="block sm:col-span-2">
          <span className={LABEL}>Address</span>
          <input required maxLength={200} {...field('address')} className={INPUT} autoComplete="off" />
        </label>
        <label className="block sm:col-span-2">
          <span className={LABEL}>Google Maps link <span className="font-normal text-muted">(optional)</span></span>
          <input type="url" inputMode="url" maxLength={500} {...field('map_url')} placeholder="https://maps.app.goo.gl/…" className={INPUT} autoComplete="off" />
          <span className="mt-1 block text-xs text-muted">In Google Maps, find the place, tap Share, then Copy link, and paste it here. “Get directions” on the site opens it. Left empty, it searches the address.</span>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <label className="block">
          <span className={LABEL}>First day</span>
          <input required type="date" {...field('starts_on')} className={INPUT} />
        </label>
        <label className="block">
          <span className={LABEL}>Last day</span>
          <input required type="date" min={form.starts_on || undefined} {...field('ends_on')} className={INPUT} />
        </label>
        <label className="block">
          <span className={LABEL}>Opens</span>
          <input required type="time" {...field('opens_at')} className={INPUT} />
        </label>
        <label className="block">
          <span className={LABEL}>Closes</span>
          <input required type="time" {...field('closes_at')} className={INPUT} />
        </label>
      </div>

      <div>
        <span className={LABEL}>Photo of the place <span className="font-normal text-muted">(optional)</span></span>
        <input ref={fileInput} type="file" accept="image/*" onChange={pick} className="sr-only" tabIndex={-1} aria-hidden="true" />
        {photo ? (
          <div className="admin-note-in flex flex-wrap items-end gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- a preview of the picked photo */}
            <img src={photo.url} alt="The photo of the place" className="w-full max-w-72 aspect-[16/10] rounded-xl object-cover bg-sky-tint-light" />
            <div className="flex gap-2">
              <button type="button" onClick={() => fileInput.current?.click()} disabled={reading} className={SECONDARY}>{reading ? 'Reading…' : 'Change'}</button>
              <button type="button" onClick={dropPhoto} className="lift min-h-11 px-5 rounded-full text-danger font-semibold hover:bg-danger/10">Remove</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => fileInput.current?.click()} disabled={reading}
            className="group w-full max-w-72 aspect-[16/10] rounded-xl border-2 border-dashed border-navy/25 bg-sky-tint-light/50 grid place-items-center text-sm font-semibold text-navy hover:border-accent-blue hover:bg-sky-tint-light transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue">
            <span className="grid justify-items-center gap-1.5">
              <svg viewBox="0 0 24 24" className="w-7 h-7 text-navy/60 transition-transform duration-300 group-hover:-translate-y-0.5" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.8" /><path d="m21 16-5-5-8 8" /></svg>
              {reading ? 'Reading…' : 'Add a photo'}
            </span>
          </button>
        )}
      </div>

      {error && <div className="admin-note-in"><Note note={{ text: error, type: 'error' }} /></div>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button type="button" onClick={onCancel} className={SECONDARY}>Cancel</button>
        <button disabled={!!busy || reading} className={PRIMARY}>{busy || (popup ? 'Save changes' : 'Add pop-up')}</button>
      </div>
    </form>
  );
}
