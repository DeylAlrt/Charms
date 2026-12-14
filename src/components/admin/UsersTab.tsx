"use client";

import { useContext, useEffect, useState } from 'react';
import { ACCESS_LABEL, INPUT, LABEL, MeContext, Note, PRIMARY, api, initialsOf, type Me } from './adminUi';

type User = { email: string; name: string | null; access: Me['access']; added: string; lastSeen: string | null };

const NAME_MAX = 60; // src/lib/adminUsers.ts
const ACTIVE_MINUTES = 10;

/** "Signed in now", "Last active 3 h ago", "Hasn't signed in yet". */
function activity(user: User) {
  if (!user.lastSeen) return { text: 'Hasn’t signed in yet', now: false };
  const minutes = (Date.now() - Date.parse(user.lastSeen)) / 60_000;
  if (minutes < ACTIVE_MINUTES) return { text: 'Signed in now', now: true };
  const ago = minutes < 60 ? `${Math.round(minutes)} min` : minutes < 48 * 60 ? `${Math.round(minutes / 60)} h` : `${Math.round(minutes / 1440)} days`;
  return { text: `Last active ${ago} ago`, now: false };
}

const EMPTY = { email: '', name: '', access: 'view' as 'view' | 'edit' };

/** Owners only: who can use the admin panel, their names and access. */
export default function UsersTab({ onRenamed }: { onRenamed: (name: string | null) => void }) {
  const me = useContext(MeContext)!;
  const [users, setUsers] = useState<User[] | null>(null);
  const [note, setNote] = useState<{ text: string; type: 'error' | 'ok' } | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    api('GET', '/api/admin/users').then(d => {
      if (d.success) setUsers(d.users as User[]);
      else setNote({ text: d.error ?? 'Could not load the users.', type: 'error' });
    });
  }, []);

  const put = (user: User) => setUsers(list => list?.map(u => (u.email === user.email ? user : u)) ?? null);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy('add');
    const d = await api('POST', '/api/admin/users', form);
    setBusy(null);
    if (!d.success) return setNote({ text: d.error ?? 'Could not add the user.', type: 'error' });
    const user = d.user as User;
    setUsers(list => {
      const owners = list?.filter(u => u.access === 'owner') ?? [];
      return [...owners, user, ...(list?.filter(u => u.access !== 'owner') ?? [])];
    });
    setForm(EMPTY);
    setNote({ text: `Added ${user.name || user.email}. They sign in at this page with their email.`, type: 'ok' });
  };

  const update = async (user: User, fields: { name?: string; access?: 'view' | 'edit' }) => {
    setBusy(user.email);
    const d = await api('PATCH', '/api/admin/users', { email: user.email, ...fields });
    setBusy(null);
    if (!d.success) return setNote({ text: d.error ?? 'Could not save.', type: 'error' });
    const saved = d.user as User;
    put({ ...saved, lastSeen: saved.lastSeen ?? user.lastSeen });
    if (saved.email === me.email) onRenamed(saved.name);
    setNote({ text: `Saved ${saved.name || saved.email}.`, type: 'ok' });
  };

  const remove = async (user: User) => {
    if (!confirm(`Remove ${user.name || user.email}? They’re signed out at once and can’t sign in again (you can add them back later).`)) return;
    setBusy(user.email);
    const d = await api('DELETE', '/api/admin/users', { email: user.email });
    setBusy(null);
    if (!d.success) return setNote({ text: d.error ?? 'Could not remove the user.', type: 'error' });
    setUsers(list => list?.filter(u => u.email !== user.email) ?? null);
    setNote({ text: `Removed ${user.name || user.email}.`, type: 'ok' });
  };

  return (
    <div className="space-y-4">
      <form onSubmit={add} className="bg-white rounded-2xl border border-navy/10 p-4 space-y-3">
        <h2 className="font-bold text-navy">Add a user</h2>
        <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-3">
          <label className="block">
            <span className={LABEL}>Name</span>
            <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} maxLength={NAME_MAX} className={INPUT} placeholder="Maria" />
          </label>
          <label className="block">
            <span className={LABEL}>Email</span>
            <input required type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className={INPUT} placeholder="maria@example.com" />
          </label>
          <label className="block">
            <span className={LABEL}>Access</span>
            <select value={form.access} onChange={e => setForm({ ...form, access: e.target.value as 'view' | 'edit' })} className={INPUT}>
              <option value="view">View only</option>
              <option value="edit">Can edit</option>
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">They sign in on this page with their email. View only: they can look at everything but change nothing.</p>
          <button disabled={busy === 'add'} className={PRIMARY}>{busy === 'add' ? 'Adding…' : 'Add user'}</button>
        </div>
      </form>

      <Note note={note} />

      {!users ? <p className="text-muted">Loading users…</p> : (
        <ol className="space-y-2">
          {users.map(u => <UserRow key={u.email} user={u} you={u.email === me.email} busy={busy === u.email} onSave={fields => update(u, fields)} onRemove={() => remove(u)} />)}
        </ol>
      )}
    </div>
  );
}

function UserRow({ user: u, you, busy, onSave, onRemove }: {
  user: User; you: boolean; busy: boolean;
  onSave: (fields: { name?: string; access?: 'view' | 'edit' }) => void;
  onRemove: () => void;
}) {
  const [name, setName] = useState(u.name ?? '');
  const seen = activity(u);
  const owner = u.access === 'owner';

  return (
    <li className="bg-white rounded-2xl border border-navy/10 px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-3">
      <span className="relative w-10 h-10 shrink-0 grid place-items-center rounded-full bg-sky-tint text-navy text-sm font-bold" aria-hidden="true">
        {initialsOf(u.name, u.email)}
        {seen.now && <span className="absolute -right-0.5 -bottom-0.5 w-3 h-3 rounded-full bg-success ring-2 ring-white" />}
      </span>
      <div className="flex-1 min-w-52">
        <form onSubmit={e => { e.preventDefault(); onSave({ name }); }} className="flex items-center gap-2">
          <input
            value={name} onChange={e => setName(e.target.value)} maxLength={NAME_MAX} placeholder="Add a name"
            aria-label={`Name of ${u.email}`}
            className="min-w-0 flex-1 min-h-9 px-2 -mx-2 rounded-lg font-semibold text-navy bg-transparent outline-none hover:bg-sky-tint-light focus:bg-white focus:ring-2 focus:ring-accent-blue"
          />
          {name.trim() !== (u.name ?? '') && <button disabled={busy} className="min-h-9 px-3.5 rounded-full bg-navy text-white text-sm font-bold disabled:opacity-60">Save</button>}
        </form>
        <p className="text-sm text-muted break-all">
          {u.email}{you && ' · you'} · <span className={seen.now ? 'text-success font-semibold' : ''}>{seen.text}</span>
        </p>
      </div>
      {owner ? (
        <span className="min-h-9 px-3.5 inline-flex items-center rounded-full bg-sky-tint-light text-sm font-semibold text-navy">{ACCESS_LABEL.owner}</span>
      ) : (
        <div className="flex items-center gap-2">
          <select
            value={u.access} disabled={busy} onChange={e => onSave({ access: e.target.value as 'view' | 'edit' })}
            aria-label={`Access for ${u.name || u.email}`}
            className="min-h-9 px-3 rounded-full border-2 border-navy/20 bg-white text-sm font-semibold text-navy"
          >
            <option value="view">View only</option>
            <option value="edit">Can edit</option>
          </select>
          <button
            type="button" onClick={onRemove} disabled={busy}
            className="min-h-9 px-3.5 rounded-full border-2 border-danger/40 text-danger text-sm font-semibold hover:bg-danger hover:text-white transition-colors disabled:opacity-60"
          >
            Remove
          </button>
        </div>
      )}
    </li>
  );
}
