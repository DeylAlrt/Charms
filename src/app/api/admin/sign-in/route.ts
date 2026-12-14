import { NextRequest, NextResponse } from 'next/server';
import { isEmail, text, tooManyAttempts } from '@/lib/antiSpam';
import { SignInError } from '@/lib/customerAuth';
import { isSameSite, sendAdminLink } from '@/lib/admin';

const NO_STORE = { 'Cache-Control': 'no-store' };

/** Emails the admin a sign-in link. Says the same thing for any email, so it doesn't reveal who's an admin. */
export async function POST(request: NextRequest) {
  try {
    if (!isSameSite(request)) return NextResponse.json({ success: false, error: 'Not allowed.' }, { status: 403, headers: NO_STORE });
    const body = await request.json().catch(() => ({}));
    const email = text(body?.email, 254).toLowerCase();
    if (!isEmail(email)) return NextResponse.json({ success: false, error: 'Please check the email address.' }, { status: 400, headers: NO_STORE });
    if (tooManyAttempts(request, 'admin-sign-in', 5, 5) || tooManyAttempts(request, `admin-sign-in:${email}`, 3, 5)) {
      return NextResponse.json({ success: false, error: 'Too many tries. Please wait a few minutes.' }, { status: 429, headers: NO_STORE });
    }
    await sendAdminLink(email, request, body?.remember === true);
    return NextResponse.json({ success: true }, { headers: NO_STORE });
  } catch (err) {
    if (!(err instanceof SignInError)) console.error('Sending the admin sign-in link failed:', err);
    const error = err instanceof SignInError ? err.message : "We couldn't send the link right now. Please try again in a few minutes.";
    return NextResponse.json({ success: false, error }, { status: 500, headers: NO_STORE });
  }
}
