import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookies, signOut } from '@/lib/customerAuth';
import { ADMIN_COOKIES } from '@/lib/admin';

export async function POST(request: NextRequest) {
  await signOut(request, ADMIN_COOKIES);
  const res = NextResponse.json({ success: true });
  clearSessionCookies(res, ADMIN_COOKIES);
  return res;
}
