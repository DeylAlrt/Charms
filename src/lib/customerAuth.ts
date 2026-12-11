import type { NextRequest, NextResponse } from 'next/server';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabaseConfig';

/**
 * Customer sign-in with Supabase Auth: the customer types their email, gets
 * a one-time code by email, and types it in. No passwords.
 *
 * The session is kept in two cookies the page's scripts can't read
 * (httpOnly): a short-lived access token and a refresh token. Every account
 * request checks the access token with Supabase, renewing it when it expires.
 * The admin panel (src/lib/admin.ts) uses the same helpers with its own cookies.
 */

const AUTH = `${SUPABASE_URL}/auth/v1`;

/** The cookies a session is kept in. Customers and the admin panel each have their own. */
export type SessionCookies = { access: string; refresh: string; days: number };
const CUSTOMER: SessionCookies = { access: 'nv_access', refresh: 'nv_refresh', days: 30 };

export type Session = { access_token: string; refresh_token: string; expires_in: number };

async function auth(path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
  const res = await fetch(`${AUTH}${path}`, {
    method: init.method ?? 'POST',
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      'Content-Type': 'application/json',
      ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

/** A sign-in problem, with a message for the customer. */
export class SignInError extends Error {}

/** Emails a sign-in code. Throws a SignInError if it can't. */
export async function sendSignInCode(email: string): Promise<void> {
  const { ok, status, data } = await auth('/otp', { body: { email, create_user: true } });
  if (ok) return;
  console.error('Supabase could not send a sign-in code:', status, data);
  if (status === 429) throw new SignInError('A code was just sent — please wait a minute before asking for another.');
  throw new SignInError("We couldn't send the code right now — please try again in a few minutes.");
}

/** Checks the code. Returns the new session, or null if the code is wrong or expired. */
export async function verifySignInCode(email: string, code: string): Promise<Session | null> {
  const { ok, data } = await auth('/verify', { body: { type: 'email', email, token: code } });
  return ok && data.access_token ? (data as Session) : null;
}

/** The email behind an access token, or null if Supabase doesn't accept it. */
export async function emailForToken(accessToken: string): Promise<string | null> {
  const { ok, data } = await auth('/user', { method: 'GET', token: accessToken });
  return ok && data.email ? String(data.email) : null;
}

/** Emails a sign-in link (Supabase's "Reset Password" email) that opens `redirectTo`. */
export async function sendSignInLink(email: string, redirectTo: string): Promise<void> {
  const { ok, status, data } = await auth(`/recover?redirect_to=${encodeURIComponent(redirectTo)}`, { body: { email } });
  if (ok) return;
  console.error('Supabase could not send a sign-in link:', status, data);
  if (status === 429) throw new SignInError('A link was just sent — please wait a minute before asking for another.');
  throw new SignInError("We couldn't send the link right now — please try again in a few minutes.");
}

/** Puts the session in the cookies of a response. */
export function setSessionCookies(res: NextResponse, session: Session, names = CUSTOMER) {
  const base = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/' };
  res.cookies.set(names.access, session.access_token, { ...base, maxAge: session.expires_in });
  res.cookies.set(names.refresh, session.refresh_token, { ...base, maxAge: names.days * 24 * 60 * 60 });
}

export function clearSessionCookies(res: NextResponse, names = CUSTOMER) {
  res.cookies.delete(names.access);
  res.cookies.delete(names.refresh);
}

export type Customer = { email: string; renewed: Session | null };

/**
 * The signed-in customer, or null. If the access token has expired, the
 * refresh token renews it — pass the result to applyRenewal() on the response.
 */
export async function getCustomer(request: NextRequest, names = CUSTOMER): Promise<Customer | null> {
  const access = request.cookies.get(names.access)?.value;
  if (access) {
    const email = await emailForToken(access);
    if (email) return { email, renewed: null };
  }
  const refresh = request.cookies.get(names.refresh)?.value;
  if (!refresh) return null;
  const { ok, data } = await auth('/token?grant_type=refresh_token', { body: { refresh_token: refresh } });
  if (!ok || !data.access_token || !data.user?.email) return null;
  return { email: String(data.user.email), renewed: data as Session };
}

/** Saves a renewed session (if any) on the response. */
export function applyRenewal(res: NextResponse, customer: Customer | null, names = CUSTOMER) {
  if (customer?.renewed) setSessionCookies(res, customer.renewed, names);
  return res;
}

/** Signs the customer out at Supabase too (best effort). */
export async function signOut(request: NextRequest, names = CUSTOMER): Promise<void> {
  const access = request.cookies.get(names.access)?.value;
  if (access) await auth('/logout', { token: access }).catch(() => undefined);
}
