import { NextRequest, NextResponse } from 'next/server';
import { applyRenewal, getCustomer, sendSignInLink, type Customer, type SessionCookies } from './customerAuth';
import { supabase } from './supabaseServer';

/**
 * The admin panel (/admin). Only the emails in the ADMIN_EMAILS environment
 * variable (comma separated, set in Vercel and .env.local) can sign in.
 *
 * Signing in: the admin types their email and gets a link by email (Supabase's
 * "Reset Password" email — customers never use passwords, so it's free for this).
 * The link opens /admin/callback, which hands the session to /api/admin/session.
 * The session lives in its own cookies, separate from the customer sign-in.
 */

export const ADMIN_COOKIES: SessionCookies = { access: 'nv_admin_access', refresh: 'nv_admin_refresh', days: 7 };

const adminEmails = () => (process.env.ADMIN_EMAILS ?? '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);

export const isAdminEmail = (email: string) => adminEmails().includes(email.trim().toLowerCase());

/** Emails the sign-in link, if it's an admin email (anyone else gets nothing, without being told). */
export async function sendAdminLink(email: string, origin: string): Promise<void> {
  if (!isAdminEmail(email)) return;
  // Make sure the admin has a Supabase account (the link is only sent to existing ones)
  await supabase('/auth/v1/admin/users', { method: 'POST', body: { email, email_confirm: true } })
    .catch(() => undefined); // already there
  await sendSignInLink(email, `${origin}/admin/callback`);
}

/** The signed-in admin, or null. */
export async function getAdmin(request: NextRequest): Promise<Customer | null> {
  const admin = await getCustomer(request, ADMIN_COOKIES);
  return admin && isAdminEmail(admin.email) ? admin : null;
}

/** A problem to show the admin as it is. */
export class AdminError extends Error {}

type Handler = (request: NextRequest, admin: Customer) => Promise<Record<string, unknown> | void>;

/**
 * An admin-only API route: answers 401 unless an admin is signed in, and
 * { success: true, ...result } or { success: false, error } otherwise.
 */
export function adminRoute(handler: Handler) {
  return async (request: NextRequest) => {
    const admin = await getAdmin(request);
    if (!admin) return NextResponse.json({ success: false, signedIn: false, error: 'Please sign in again.' }, { status: 401 });
    try {
      const result = await handler(request, admin);
      return applyRenewal(NextResponse.json({ success: true, ...result }), admin, ADMIN_COOKIES);
    } catch (err) {
      if (!(err instanceof AdminError)) console.error('Admin request failed:', err);
      const error = err instanceof AdminError ? err.message : 'Something went wrong — please try again.';
      return applyRenewal(NextResponse.json({ success: false, error }, { status: err instanceof AdminError ? 400 : 500 }), admin, ADMIN_COOKIES);
    }
  };
}

/** The request's JSON body ({} if there isn't one). */
export async function bodyOf(request: NextRequest): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => ({}));
  return body && typeof body === 'object' ? body : {};
}
