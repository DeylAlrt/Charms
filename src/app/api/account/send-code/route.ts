import { NextRequest, NextResponse } from 'next/server';
import { isEmail, text, tooManyAttempts } from '@/lib/antiSpam';
import { SignInError, sendSignInCode } from '@/lib/customerAuth';

/** Emails a one-time sign-in code to the customer. */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = text(body.email, 254).toLowerCase();
    if (!isEmail(email)) return NextResponse.json({ success: false, error: 'Please check your email address.' }, { status: 400 });
    if (typeof body.website === 'string' && body.website) return NextResponse.json({ success: true }); // a bot filled the hidden field
    if (tooManyAttempts(request, 'send-code', 5) || tooManyAttempts(request, `send-code:${email}`, 3)) {
      return NextResponse.json({ success: false, error: 'Too many codes asked for — please wait a few minutes.' }, { status: 429 });
    }
    await sendSignInCode(email);
    return NextResponse.json({ success: true });
  } catch (err) {
    // Only our own messages reach the customer; anything else (a timeout, a bad request) gets a plain one
    if (!(err instanceof SignInError)) console.error('Sending a sign-in code failed:', err);
    const error = err instanceof SignInError ? err.message : "We couldn't send the code right now — please try again in a few minutes.";
    return NextResponse.json({ success: false, error }, { status: 500 });
  }
}
