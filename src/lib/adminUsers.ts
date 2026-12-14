import { AdminError, isOwnerEmail, type AdminAccess } from './admin';
import { isEmail } from './antiSpam';
import { supabase } from './supabaseServer';

/**
 * The admin panel's users (Users page, owners only). The owners are the
 * ADMIN_EMAILS in Vercel (see admin.ts): they're listed too, can be renamed,
 * but can't be changed to view/edit or removed here.
 */

export const NAME_MAX = 60;

type Row = { email: string; name: string | null; access: 'edit' | 'view'; created_at: string; last_seen_at: string | null };
export type ListedUser = { email: string; name: string | null; access: AdminAccess; added: string; lastSeen: string | null };

const COLUMNS = 'email,name,access,created_at,last_seen_at';

const listed = (r: Row): ListedUser => ({
  email: r.email,
  name: r.name,
  access: isOwnerEmail(r.email) ? 'owner' : r.access,
  added: r.created_at,
  lastSeen: r.last_seen_at,
});

/** Everyone who can use the admin panel: owners first, then the newest added first. */
export async function listUsers(): Promise<ListedUser[]> {
  const rows = await supabase<Row[]>(`/rest/v1/admin_users?select=${COLUMNS}&order=created_at.desc`);
  const users = rows.map(listed);
  // An owner who hasn't signed in since this page came along has no row yet
  for (const email of (process.env.ADMIN_EMAILS ?? '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean)) {
    if (!users.some(u => u.email === email)) users.push({ email, name: null, access: 'owner', added: '', lastSeen: null });
  }
  return users.sort((a, b) => Number(b.access === 'owner') - Number(a.access === 'owner'));
}

const emailOf = (value: unknown) => {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!isEmail(email)) throw new AdminError('Please check the email address.');
  return email;
};

const nameOf = (value: unknown) => {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (name.length > NAME_MAX) throw new AdminError(`Names can be up to ${NAME_MAX} letters.`);
  return name || null;
};

const accessOf = (value: unknown): 'edit' | 'view' => {
  if (value !== 'edit' && value !== 'view') throw new AdminError('Please choose View or Edit.');
  return value;
};

/** Adds a user: { email, name, access }. They sign in at /admin with that email. */
export async function addUser(body: Record<string, unknown>): Promise<ListedUser> {
  const email = emailOf(body.email);
  if (isOwnerEmail(email)) throw new AdminError('That’s an owner email: it can already sign in.');
  const rows = await supabase<Row[]>(`/rest/v1/admin_users?select=email&email=eq.${encodeURIComponent(email)}`);
  if (rows.length) throw new AdminError('That email is already a user.');
  const [row] = await supabase<Row[]>(`/rest/v1/admin_users?select=${COLUMNS}`, {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: { email, name: nameOf(body.name), access: accessOf(body.access) },
  });
  return listed(row);
}

/** Renames a user, or changes their access: { email, name?, access? }. */
export async function updateUser(body: Record<string, unknown>): Promise<ListedUser> {
  const email = emailOf(body.email);
  const fields: Record<string, unknown> = {};
  if ('name' in body) fields.name = nameOf(body.name);
  if ('access' in body) {
    if (isOwnerEmail(email)) throw new AdminError('An owner always has full access.');
    fields.access = accessOf(body.access);
  }
  if (!Object.keys(fields).length) throw new AdminError('Nothing to change.');
  // Owners' rows are made when they sign in; make one now if they haven't yet
  if (isOwnerEmail(email)) {
    await supabase('/rest/v1/admin_users?on_conflict=email', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: { email } });
  }
  const [row] = await supabase<Row[]>(`/rest/v1/admin_users?email=eq.${encodeURIComponent(email)}&select=${COLUMNS}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: fields,
  });
  if (!row) throw new AdminError('That user was not found. They may have been removed.');
  return listed(row);
}

/** Removes a user: they're signed out at once and can't sign in again. */
export async function removeUser(body: Record<string, unknown>): Promise<void> {
  const email = emailOf(body.email);
  if (isOwnerEmail(email)) throw new AdminError('An owner can’t be removed here (they’re set in Vercel, ADMIN_EMAILS).');
  await supabase(`/rest/v1/admin_users?email=eq.${encodeURIComponent(email)}`, { method: 'DELETE' });
}
