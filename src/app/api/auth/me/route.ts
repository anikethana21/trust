import { NextResponse } from 'next/server';
import { getAuthenticatedTrustee, TRUSTEE_COOKIE_NAME } from '@/lib/auth';

export async function GET() {
  const trustee = await getAuthenticatedTrustee();
  if (!trustee) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  return NextResponse.json({
    authenticated: true,
    email: trustee.email,
    mustChangePassword: trustee.mustChangePassword
  });
}

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(TRUSTEE_COOKIE_NAME);
  return res;
}
