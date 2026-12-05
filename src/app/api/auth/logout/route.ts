import { NextResponse } from 'next/server';
import { getAuthenticatedTrustee, recordAuditLog, TRUSTEE_COOKIE_NAME } from '@/lib/auth';

export async function POST() {
  const trustee = await getAuthenticatedTrustee();
  if (trustee) {
    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'LOGOUT',
      entityType: 'trustee_session',
      summary: `Trustee ${trustee.email} logged out`
    });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.delete(TRUSTEE_COOKIE_NAME);
  return res;
}

