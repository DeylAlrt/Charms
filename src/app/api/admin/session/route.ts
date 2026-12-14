import { NextRequest, NextResponse } from 'next/server';
import { tooManyAttempts } from '@/lib/antiSpam';
import { AdminError, getAdmin, isSameSite, setAdminCookie, startAdminSession } from '@/lib/admin';

const NO_STORE = { 'Cache-Control': 'no-store' };

/** Who's signed in to the admin panel: { signedIn: true, email, name, access } ({ signedIn: false } if no one). */
export async function GET(request: NextRequest) {
  const user = await getAdmin(request).catch(() => null);
  return NextResponse.json(user ? { signedIn: true, ...user } : { signedIn: false }, { headers: NO_STORE });
}

/** The sign-in link's session and state (from /admin/callback) → the admin cookie. See src/lib/admin.ts. */
export async function POST(request: NextRequest) {
  try {
    if (!isSameSite(request)) return NextResponse.json({ success: false, error: 'Not allowed.' }, { status: 403, headers: NO_STORE });
    if (tooManyAttempts(request, 'admin-session', 10, 5)) {
      return NextResponse.json({ success: false, error: 'Too many tries. Please wait a few minutes.' }, { status: 429, headers: NO_STORE });
    }
    const body = await request.json().catch(() => ({}));
    const { email, remember } = await startAdminSession(body?.state, body?.access_token);
    const res = NextResponse.json({ success: true }, { headers: NO_STORE });
    setAdminCookie(res, email, remember);
    return res;
  } catch (err) {
    if (!(err instanceof AdminError)) console.error('Admin sign-in failed:', err);
    const error = err instanceof AdminError ? err.message : 'Something went wrong. Please ask for a new link.';
    return NextResponse.json({ success: false, error }, { status: err instanceof AdminError ? 401 : 500, headers: NO_STORE });
  }
}
