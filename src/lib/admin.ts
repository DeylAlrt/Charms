import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { emailForToken, endSession, sendSignInLink } from './customerAuth';
import { BUILDER_URL } from './siteUrls';
import { supabase } from './supabaseServer';

/**
 * The admin panel (/admin) — who may use it, and how they sign in.
 *
 * Only the emails in the ADMIN_EMAILS environment variable (comma separated,
 * set in Vercel and .env.local — never in the code) can sign in:
 *
 *  1. The admin types their email on /admin. If it's an admin email, the server
 *     asks Supabase to email a sign-in link (Supabase's "Reset Password" email —
 *     customers never use passwords). The link carries a `state` the server
 *     signed: which email, and that it expires in an hour.
 *  2. The link opens /admin/callback, which sends Supabase's session and the
 *     state to /api/admin/session. The server checks both: the session is for
 *     that email, the state is genuine and unexpired, and the email is still an
 *     admin. Then it ends the Supabase session and gives the browser its own
 *     admin cookie, signed by the server, valid for SESSION_HOURS.
 *
 * So a Supabase sign-in on its own (a customer code, a link someone else
 * asked Supabase for) never opens the admin panel: only a link this server
 * sent does. Every admin request checks the cookie's signature and expiry and
 * that the email is still in ADMIN_EMAILS (removing it locks the admin out at once).
 */

const COOKIE = 'nv_admin';
const COOKIE_PATH = '/api/admin';          // the cookie is only ever sent to the admin API
const SESSION_HOURS = 12;
const LINK_MINUTES = 60;

const adminEmails = () => (process.env.ADMIN_EMAILS ?? '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);

export const isAdminEmail = (email: string) => adminEmails().includes(email.trim().toLowerCase());

// ---------------------------------------------------------------------------
// Signed tokens (the link's state and the session cookie)
// ---------------------------------------------------------------------------

/** The signing key: derived from the Supabase secret key, so there's nothing extra to set up (and changing that key signs every admin out). */
function signingKey(): Buffer {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error('SUPABASE_SECRET_KEY is not set in the environment.');
  return createHmac('sha256', secret).update('navillera-admin-v1').digest();
}

type Claims = { kind: 'state' | 'session'; email: string; exp: number; nonce: string };

const b64 = (buf: Buffer) => buf.toString('base64url');
const sign = (payload: string) => b64(createHmac('sha256', signingKey()).update(payload).digest());

function seal(kind: Claims['kind'], email: string, minutes: number): string {
  const claims: Claims = { kind, email: email.toLowerCase(), exp: Date.now() + minutes * 60_000, nonce: b64(randomBytes(16)) };
  const payload = b64(Buffer.from(JSON.stringify(claims)));
  return `${payload}.${sign(payload)}`;
}

/** The email in a token this server signed, of this kind and not expired — or null. */
function unseal(token: unknown, kind: Claims['kind']): string | null {
  if (typeof token !== 'string' || token.length > 1000) return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString()) as Claims;
    if (claims.kind !== kind || typeof claims.email !== 'string' || !(claims.exp > Date.now())) return null;
    return claims.email;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Signing in and out
// ---------------------------------------------------------------------------

/**
 * Where the link may send the admin back to: this site only (the live site,
 * this Vercel deployment, or your own computer) — never a site named in the request.
 */
function trustedOrigin(request: NextRequest): string {
  const origin = request.nextUrl.origin;
  const allowed = [
    BUILDER_URL,
    process.env.VERCEL_URL && `https://${process.env.VERCEL_URL}`,
    process.env.VERCEL_BRANCH_URL && `https://${process.env.VERCEL_BRANCH_URL}`,
  ];
  if (allowed.includes(origin) || /^http:\/\/localhost:\d+$/.test(origin)) return origin;
  return BUILDER_URL;
}

/** Emails the sign-in link, if it's an admin email (anyone else gets nothing, without being told). */
export async function sendAdminLink(email: string, request: NextRequest): Promise<void> {
  if (!isAdminEmail(email)) return;
  // Make sure the admin has a Supabase account (the link is only sent to existing ones)
  await supabase('/auth/v1/admin/users', { method: 'POST', body: { email, email_confirm: true } })
    .catch(() => undefined); // already there
  const state = seal('state', email, LINK_MINUTES);
  await sendSignInLink(email, `${trustedOrigin(request)}/admin/callback?state=${encodeURIComponent(state)}`);
}

/** A problem to show the admin as it is. */
export class AdminError extends Error {}

/**
 * Turns the link's Supabase session into an admin session (see the top of this file).
 * Returns the admin's email; throws an AdminError if anything doesn't check out.
 */
export async function startAdminSession(state: unknown, accessToken: unknown): Promise<string> {
  const email = unseal(state, 'state');
  if (!email) throw new AdminError('That link has expired or was not sent by this site — please ask for a new one.');
  if (typeof accessToken !== 'string' || accessToken.length > 5000) throw new AdminError('That link is incomplete — please ask for a new one.');
  const tokenEmail = await emailForToken(accessToken);
  if (!tokenEmail || tokenEmail.toLowerCase() !== email || !isAdminEmail(email)) {
    throw new AdminError('That link has expired or is not for an admin — please ask for a new one.');
  }
  await endSession(accessToken); // the Supabase session isn't needed any more
  return email;
}

export function setAdminCookie(res: NextResponse, email: string) {
  res.cookies.set(COOKIE, seal('session', email, SESSION_HOURS * 60), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: COOKIE_PATH,
    maxAge: SESSION_HOURS * 60 * 60,
  });
}

export function clearAdminCookie(res: NextResponse) {
  res.cookies.set(COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: COOKIE_PATH, maxAge: 0 });
}

/** The signed-in admin's email, or null. */
export function getAdmin(request: NextRequest): string | null {
  const email = unseal(request.cookies.get(COOKIE)?.value, 'session');
  return email && isAdminEmail(email) ? email : null;
}

/**
 * Whether a request that changes something comes from this site's own pages.
 * (The cookie is SameSite=Strict too — this is a second lock.)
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

type Handler = (request: NextRequest, email: string) => Promise<Record<string, unknown> | void>;

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * An admin-only API route: 401 unless an admin is signed in, 403 for changes
 * from another site, and { success: true, ...result } or { success: false, error }.
 */
export function adminRoute(handler: Handler) {
  return async (request: NextRequest) => {
    const email = getAdmin(request);
    if (!email) return NextResponse.json({ success: false, signedIn: false, error: 'Please sign in again.' }, { status: 401, headers: NO_STORE });
    if (request.method !== 'GET' && !isSameSite(request)) {
      return NextResponse.json({ success: false, error: 'Not allowed.' }, { status: 403, headers: NO_STORE });
    }
    try {
      const result = await handler(request, email);
      return NextResponse.json({ success: true, ...result }, { headers: NO_STORE });
    } catch (err) {
      if (!(err instanceof AdminError)) console.error('Admin request failed:', err);
      const error = err instanceof AdminError ? err.message : 'Something went wrong — please try again.';
      return NextResponse.json({ success: false, error }, { status: err instanceof AdminError ? 400 : 500, headers: NO_STORE });
    }
  };
}

/** The request's JSON body ({} if there isn't one). */
export async function bodyOf(request: NextRequest): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => ({}));
  return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
}
