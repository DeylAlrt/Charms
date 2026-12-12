import { NextRequest, NextResponse } from 'next/server';
import { tooManyAttempts } from '@/lib/antiSpam';
import { photoUploadLink } from '@/lib/photoUploads';
import { CORS_HEADERS } from '@/lib/shopOrder';

/**
 * A one-time link to upload a customer's photo for a photo charm (both sites):
 * { contentType } → { uploadUrl, path }. The browser then PUTs the photo to
 * uploadUrl and sends `path` with its order.
 */

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  const headers = CORS_HEADERS;
  if (tooManyAttempts(request, 'photo-upload', 40)) {
    return NextResponse.json({ success: false, error: 'Too many photos at once. Please wait a few minutes and try again.' }, { status: 429, headers });
  }
  const body = await request.json().catch(() => ({}));
  try {
    const link = await photoUploadLink(String(body?.contentType ?? ''));
    return NextResponse.json({ success: true, ...link }, { headers });
  } catch (err) {
    const message = (err as Error).message;
    if (message.startsWith('Please')) return NextResponse.json({ success: false, error: message }, { status: 400, headers });
    console.error('Could not make a photo upload link:', err);
    return NextResponse.json({ success: false, error: 'Could not upload your photo right now. Please try again.' }, { status: 500, headers });
  }
}
