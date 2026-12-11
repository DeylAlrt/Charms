import { NextRequest, NextResponse } from 'next/server';
import { isEmail, text, tooManyAttempts } from '@/lib/antiSpam';
import { SignInError } from '@/lib/customerAuth';
import { sendAdminLink } from '@/lib/admin';

/** Emails the admin a sign-in link. Says the same thing for any email, so it doesn't reveal who's an admin. */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = text(body.email, 254).toLowerCase();
    if (!isEmail(email)) return NextResponse.json({ success: false, error: 'Please check the email address.' }, { status: 400 });
    if (tooManyAttempts(request, 'admin-sign-in', 5)) {
      return NextResponse.json({ success: false, error: 'Too many tries — please wait a few minutes.' }, { status: 429 });
    }
    await sendAdminLink(email, request.nextUrl.origin);
    return NextResponse.json({ success: true });
  } catch (err) {
    if (!(err instanceof SignInError)) console.error('Sending the admin sign-in link failed:', err);
    const error = err instanceof SignInError ? err.message : "We couldn't send the link right now — please try again in a few minutes.";
    return NextResponse.json({ success: false, error }, { status: 500 });
  }
}
