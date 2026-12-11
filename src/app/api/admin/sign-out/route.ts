import { NextResponse } from 'next/server';
import { clearAdminCookie } from '@/lib/admin';

export async function POST() {
  const res = NextResponse.json({ success: true }, { headers: { 'Cache-Control': 'no-store' } });
  clearAdminCookie(res);
  return res;
}
