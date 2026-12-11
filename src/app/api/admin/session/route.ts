import { NextRequest, NextResponse } from 'next/server';
import { applyRenewal, emailForToken, setSessionCookies } from '@/lib/customerAuth';
import { ADMIN_COOKIES, getAdmin, isAdminEmail } from '@/lib/admin';

/** Who's signed in to the admin panel ({ signedIn: false } if no one). */
export async function GET(request: NextRequest) {
  const admin = await getAdmin(request);
  if (!admin) return NextResponse.json({ signedIn: false });
  return applyRenewal(NextResponse.json({ signedIn: true, email: admin.email }), admin, ADMIN_COOKIES);
}

/** The sign-in link's session (from /admin/callback): checked with Supabase, then kept in the admin cookies. */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const { access_token, refresh_token } = body;
  const expires_in = Number(body.expires_in) || 3600;
  if (typeof access_token !== 'string' || typeof refresh_token !== 'string') {
    return NextResponse.json({ success: false, error: 'That link is incomplete — please ask for a new one.' }, { status: 400 });
  }
  const email = await emailForToken(access_token);
  if (!email || !isAdminEmail(email)) {
    return NextResponse.json({ success: false, error: 'That link has expired or is not for an admin — please ask for a new one.' }, { status: 401 });
  }
  const res = NextResponse.json({ success: true, email });
  setSessionCookies(res, { access_token, refresh_token, expires_in }, ADMIN_COOKIES);
  return res;
}
