import { NextResponse } from 'next/server';
import { ADMIN_COOKIE, STAFF_COOKIE, SPV_COOKIE } from '@/app/lib/admin-auth';

export async function POST() {
  const res = NextResponse.json({ success: true });
  res.cookies.set(ADMIN_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  res.cookies.set(STAFF_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  res.cookies.set(SPV_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  return res;
}
