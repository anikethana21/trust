import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import {
  isAllowedTrusteeIdentifier,
  normalizeTrusteeIdentifier,
  recordAuditLog,
  shouldRequirePasswordChange,
  signSessionToken,
  TRUSTEE_COOKIE_NAME,
  verifyAndResolveTrusteeUser
} from '@/lib/auth';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const body = await req.json();
    const rawIdentifier = String(body?.identifier ?? body?.email ?? body?.phone ?? '').trim();
    const password = body?.password;
    const normalizedId = normalizeTrusteeIdentifier(rawIdentifier);

    const rate = checkRateLimit(`login:${ip}:${normalizedId}`, 8, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Too many login attempts. Try again in ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    if (!normalizedId || !password || typeof password !== 'string') {
      return NextResponse.json({ error: 'Phone number and password are required.' }, { status: 400 });
    }

    if (!isAllowedTrusteeIdentifier(normalizedId)) {
      return NextResponse.json(
        { error: 'Access denied. Only registered trustee phone numbers can log in.' },
        { status: 403 }
      );
    }

    let mustChangePassword = false;
    const sb = getSupabaseAdmin();
    if (sb) {
      const authUser = await verifyAndResolveTrusteeUser(sb, normalizedId, password);
      if (!authUser) {
        return NextResponse.json({ error: 'Invalid trustee credentials.' }, { status: 401 });
      }
      mustChangePassword = shouldRequirePasswordChange(authUser, password);
    } else {
      // Never allow unverified passwordless demo login in production deployments
      if (process.env.NODE_ENV === 'production') {
        return NextResponse.json(
          { error: 'Supabase authentication must be configured in production.' },
          { status: 503 }
        );
      }
      const initialPw = process.env.TRUSTEE_INITIAL_PASSWORD || process.env.TRUSTEE_DEMO_PASSWORD;
      if (initialPw && password !== initialPw) {
        return NextResponse.json({ error: 'Invalid trustee credentials.' }, { status: 401 });
      }
      mustChangePassword = Boolean(process.env.TRUSTEE_INITIAL_PASSWORD && password === process.env.TRUSTEE_INITIAL_PASSWORD);
    }

    const token = signSessionToken(normalizedId, mustChangePassword);
    await recordAuditLog({
      actorEmail: normalizedId,
      action: 'LOGIN',
      entityType: 'trustee_session',
      summary: mustChangePassword
        ? `Trustee ${normalizedId} logged in (first-time password change required)`
        : `Trustee ${normalizedId} logged into the portal`
    });

    const res = NextResponse.json({ ok: true, email: normalizedId, mustChangePassword });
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
