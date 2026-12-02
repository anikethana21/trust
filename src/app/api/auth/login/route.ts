import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import {
  isAllowedTrusteeEmail,
  recordAuditLog,
  signSessionToken,
  TRUSTEE_COOKIE_NAME
} from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!normalizedEmail || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    if (!isAllowedTrusteeEmail(normalizedEmail)) {
      return NextResponse.json(
        { error: 'Access denied. Only the 5 registered trustees can log in.' },
        { status: 403 }
      );
    }

    const sb = getSupabaseAdmin();
    if (sb) {
      const { error } = await sb.auth.signInWithPassword({ email: normalizedEmail, password });
      if (error) {
        return NextResponse.json({ error: 'Invalid trustee credentials.' }, { status: 401 });
      }
    }

    const token = signSessionToken(normalizedEmail);
    await recordAuditLog({
      actorEmail: normalizedEmail,
      action: 'LOGIN',
      entityType: 'trustee_session',
      summary: `Trustee ${normalizedEmail} logged into the portal`
    });

    const res = NextResponse.json({ ok: true, email: normalizedEmail });
    res.cookies.set(TRUSTEE_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 7
    });
    return res;
  } catch {
    return NextResponse.json({ error: 'Login failed.' }, { status: 500 });
  }
}
