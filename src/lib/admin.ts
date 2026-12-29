import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { emailForToken, endSession, sendSignInLink } from './customerAuth';
import { BUILDER_URL, OLD_BUILDER_URL } from './siteUrls';
import { supabase } from './supabaseServer';

/**
 * The admin panel (/admin) - who may use it, and how they sign in.
 *
 * Who can sign in:
 *  - the owners: the emails in the ADMIN_EMAILS environment variable (comma
 *    separated, set in Vercel and .env.local - never in the code). They can do
 *    everything, and only they can add, rename and remove the other users.
 *  - the users an owner added in the panel (Users page; the admin_users table,
 *    supabase/migrations/20261214000000_admin_users_and_orders.sql), each with
 *    "view" (look only) or "edit" access.
 *
 * Signing in:
 *
 *  1. The admin types their email on /admin. If it's an admin email, the server
 *     asks Supabase to email a sign-in link (Supabase's "Reset Password" email -
 *     customers never use passwords). The link carries a `state` the server
 *     signed: which email, that it expires in an hour, and whether they ticked
 *     "Remember me on this device".
 *  2. The link opens /admin/callback, which sends Supabase's session and the
 *     state to /api/admin/session. The server checks both: the session is for
 *     that email, the state is genuine and unexpired, and the email is still an
 *     admin. Then it ends the Supabase session and gives the browser its own
 *     admin cookie, signed by the server: for REMEMBER_DAYS if they ticked
 *     "Remember me", otherwise until the browser closes (SESSION_HOURS at most).
 *
 * So a Supabase sign-in on its own (a customer code, a link someone else
 * asked Supabase for) never opens the admin panel: only a link this server
 * sent does. Every admin request checks the cookie's signature and expiry, and
 * the user's access as it is now (removing a user locks them out at once).
 */

const COOKIE = 'nv_admin';
const COOKIE_PATH = '/api/admin';          // the cookie is only ever sent to the admin API
const SESSION_HOURS = 12;                  // without "Remember me": until the browser closes, at most this long
const REMEMBER_DAYS = 30;                  // with "Remember me on this device"
const LINK_MINUTES = 60;
const SEEN_EVERY_MS = 2 * 60_000;          // how often "last active" is noted

const ownerEmails = () => (process.env.ADMIN_EMAILS ?? '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);

export const isOwnerEmail = (email: string) => ownerEmails().includes(email.trim().toLowerCase());

/** What a signed-in user may do: everything (owner), change things (edit), or only look (view). */
export type AdminAccess = 'owner' | 'edit' | 'view';
export type AdminUser = { email: string; name: string | null; access: AdminAccess };

type UserRow = { email: string; name: string | null; access: 'edit' | 'view'; last_seen_at: string | null };

/**
 * Who this email is in the admin panel, or null if they can't use it.
 * Owners keep working even if the users table can't be read.
 */
async function lookUp(email: string): Promise<(AdminUser & { lastSeen: string | null }) | null> {
  const owner = isOwnerEmail(email);
  let row: UserRow | undefined;
  try {
    [row] = await supabase<UserRow[]>(`/rest/v1/admin_users?email=eq.${encodeURIComponent(email)}&select=email,name,access,last_seen_at`);
  } catch (err) {
    console.error('Could not read the admin users:', err);
    if (!owner) throw new AdminError('The admin panel is unavailable right now. Please try again in a minute.');
  }
  if (owner) return { email, name: row?.name ?? null, access: 'owner', lastSeen: row?.last_seen_at ?? null };
  return row ? { email, name: row.name, access: row.access, lastSeen: row.last_seen_at } : null;
}

/** Whether this email may sign in. */
export async function isAdminEmail(email: string): Promise<boolean> {
  return !!(await lookUp(email.trim().toLowerCase()).catch(() => null));
}

// ---------------------------------------------------------------------------
// Signed tokens (the link's state and the session cookie)
// ---------------------------------------------------------------------------

/** The signing key: derived from the Supabase secret key, so there's nothing extra to set up (and changing that key signs every admin out). */
function signingKey(): Buffer {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error('SUPABASE_SECRET_KEY is not set in the environment.');
  return createHmac('sha256', secret).update('navillera-admin-v1').digest();
}

type Claims = { kind: 'state' | 'session'; email: string; exp: number; nonce: string; remember?: boolean };

const b64 = (buf: Buffer) => buf.toString('base64url');
const sign = (payload: string) => b64(createHmac('sha256', signingKey()).update(payload).digest());

function seal(kind: Claims['kind'], email: string, minutes: number, remember = false): string {
  const claims: Claims = { kind, email: email.toLowerCase(), exp: Date.now() + minutes * 60_000, nonce: b64(randomBytes(16)), ...(remember ? { remember } : {}) };
  const payload = b64(Buffer.from(JSON.stringify(claims)));
  return `${payload}.${sign(payload)}`;
}

/** The claims of a token this server signed, of this kind and not expired - or null. */
function unseal(token: unknown, kind: Claims['kind']): Claims | null {
  if (typeof token !== 'string' || token.length > 1000) return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString()) as Claims;
    if (claims.kind !== kind || typeof claims.email !== 'string' || !(claims.exp > Date.now())) return null;
    return claims;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Signing in and out
// ---------------------------------------------------------------------------

/**
 * Where the link may send the admin back to: this site only (the live site at
 * its new or old address, this Vercel deployment, or your own computer) - never
 * a site named in the request.
 */
function trustedOrigin(request: NextRequest): string {
  const origin = request.nextUrl.origin;
  const allowed = [
    BUILDER_URL,
    OLD_BUILDER_URL,
    process.env.VERCEL_URL && `https://${process.env.VERCEL_URL}`,
    process.env.VERCEL_BRANCH_URL && `https://${process.env.VERCEL_BRANCH_URL}`,
  ];
  if (allowed.includes(origin) || /^http:\/\/localhost:\d+$/.test(origin)) return origin;
  return BUILDER_URL;
}

/**
 * Emails the sign-in link, if it's an admin email (anyone else gets nothing, without being told).
 * `remember`: the link signs in for REMEMBER_DAYS on the device that opens it.
 */
export async function sendAdminLink(email: string, request: NextRequest, remember = false): Promise<void> {
  if (!(await isAdminEmail(email))) return;
  // Make sure the admin has a Supabase account (the link is only sent to existing ones)
  await supabase('/auth/v1/admin/users', { method: 'POST', body: { email, email_confirm: true } })
    .catch(() => undefined); // already there
  const state = seal('state', email, LINK_MINUTES, remember);
  await sendSignInLink(email, `${trustedOrigin(request)}/admin/callback?state=${encodeURIComponent(state)}`);
}

/** A problem to show the admin as it is. */
export class AdminError extends Error {}

/**
 * Turns the link's Supabase session into an admin session (see the top of this file).
 * Returns the admin's email and whether to remember them; throws an AdminError if anything doesn't check out.
 */
export async function startAdminSession(state: unknown, accessToken: unknown): Promise<{ email: string; remember: boolean }> {
  const claims = unseal(state, 'state');
  if (!claims) throw new AdminError('That link has expired or was not sent by this site. Please ask for a new one.');
  const { email } = claims;
  if (typeof accessToken !== 'string' || accessToken.length > 5000) throw new AdminError('That link is incomplete. Please ask for a new one.');
  const tokenEmail = await emailForToken(accessToken);
  if (!tokenEmail || tokenEmail.toLowerCase() !== email || !(await isAdminEmail(email))) {
    throw new AdminError('That link has expired or is not for an admin. Please ask for a new one.');
  }
  await endSession(accessToken); // the Supabase session isn't needed any more
  // Owners get a row too (for their name and "last active")
  await supabase('/rest/v1/admin_users?on_conflict=email', {
    method: 'POST',
    headers: { Prefer: 'resolution=ignore-duplicates' },
    body: { email },
  }).catch(() => undefined);
  return { email, remember: claims.remember === true };
}

/**
 * The admin cookie. Remembered: kept for REMEMBER_DAYS. Otherwise the browser
 * drops it when it closes (and it stops working after SESSION_HOURS anyway).
 */
export function setAdminCookie(res: NextResponse, email: string, remember = false) {
  const minutes = remember ? REMEMBER_DAYS * 24 * 60 : SESSION_HOURS * 60;
  res.cookies.set(COOKIE, seal('session', email, minutes, remember), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: COOKIE_PATH,
    ...(remember ? { maxAge: minutes * 60 } : {}),
  });
}

export function clearAdminCookie(res: NextResponse) {
  res.cookies.set(COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: COOKIE_PATH, maxAge: 0 });
}

/**
 * The signed-in user (with their access as it is now: a removed user is
 * locked out at once), or null. Notes when they were last active.
 */
export async function getAdmin(request: NextRequest): Promise<AdminUser | null> {
  const claims = unseal(request.cookies.get(COOKIE)?.value, 'session');
  if (!claims) return null;
  const user = await lookUp(claims.email);
  if (!user) return null;
  if (!user.lastSeen || Date.now() - Date.parse(user.lastSeen) > SEEN_EVERY_MS) {
    await supabase(`/rest/v1/admin_users?email=eq.${encodeURIComponent(user.email)}`, {
      method: 'PATCH',
      body: { last_seen_at: new Date().toISOString() },
    }).catch(() => undefined);
  }
  return { email: user.email, name: user.name, access: user.access };
}

/**
 * Whether a request that changes something comes from this site's own pages.
 * (The cookie is SameSite=Strict too - this is a second lock.)
 */
export function isSameSite(request: NextRequest): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  const origin = request.headers.get('origin');
  return !origin || origin === request.nextUrl.origin;
}

// ---------------------------------------------------------------------------
// Admin API routes
// ---------------------------------------------------------------------------

type Handler = (request: NextRequest, user: AdminUser) => Promise<Record<string, unknown> | void>;

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * An admin-only API route: 401 unless an admin is signed in, 403 for changes
 * from another site or by a view-only user (or anyone but an owner, with
 * `ownerOnly`), and { success: true, ...result } or { success: false, error }.
 */
export function adminRoute(handler: Handler, { ownerOnly = false } = {}) {
  return async (request: NextRequest) => {
    let user: AdminUser | null;
    try {
      user = await getAdmin(request);
    } catch (err) {
      return NextResponse.json({ success: false, error: err instanceof AdminError ? err.message : 'Something went wrong. Please try again.' }, { status: 503, headers: NO_STORE });
    }
    if (!user) return NextResponse.json({ success: false, signedIn: false, error: 'Please sign in again.' }, { status: 401, headers: NO_STORE });
    if (request.method !== 'GET' && !isSameSite(request)) {
      return NextResponse.json({ success: false, error: 'Not allowed.' }, { status: 403, headers: NO_STORE });
    }
    if (ownerOnly && user.access !== 'owner') {
      return NextResponse.json({ success: false, error: 'Only the owner can do this.' }, { status: 403, headers: NO_STORE });
    }
    if (request.method !== 'GET' && user.access === 'view') {
      return NextResponse.json({ success: false, error: 'You can only view the admin panel. Ask the owner for edit access.' }, { status: 403, headers: NO_STORE });
    }
    try {
      const result = await handler(request, user);
      return NextResponse.json({ success: true, ...result }, { headers: NO_STORE });
    } catch (err) {
      if (!(err instanceof AdminError)) console.error('Admin request failed:', err);
      const error = err instanceof AdminError ? err.message : 'Something went wrong. Please try again.';
      return NextResponse.json({ success: false, error }, { status: err instanceof AdminError ? 400 : 500, headers: NO_STORE });
    }
  };
}

/** The request's JSON body ({} if there isn't one). */
export async function bodyOf(request: NextRequest): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => ({}));
  return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
}
