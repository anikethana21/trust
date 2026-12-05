import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedTrustee,
  recordAuditLog,
  signSessionToken,
  TRUSTEE_COOKIE_NAME,
  verifyAndResolveTrusteeUser
} from '@/lib/auth';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { getSupabaseAdmin } from '@/lib/supabase';

export async function POST(req: NextRequest) {
  const trustee = await getAuthenticatedTrustee();
  if (!trustee) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const ip = getClientIp(req.headers);
  const rate = checkRateLimit(`change-pw:${ip}:${trustee.email}`, 10, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many password change attempts. Try again in ${rate.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { error: 'Current password and new password are required.' },
        { status: 400 }
      );
    }

    if (newPassword.length < 8 || newPassword.length > 72 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      return NextResponse.json(
        { error: 'New password must be 8–72 characters and include both letters and numbers.' },
        { status: 400 }
      );
    }

    if (newPassword === currentPassword) {
      return NextResponse.json(
        { error: 'New password must be different from your current/primary password.' },
        { status: 400 }
      );
    }

    const initialPw = process.env.TRUSTEE_INITIAL_PASSWORD;
    if (initialPw && newPassword === initialPw) {
      return NextResponse.json(
        { error: 'You cannot reuse the shared initial password.' },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    if (!sb) {
      if (process.env.NODE_ENV === 'production') {
        return NextResponse.json(
          { error: 'Supabase authentication must be configured in production.' },
          { status: 503 }
        );
      }
      const token = signSessionToken(trustee.email, false);
      const res = NextResponse.json({
        ok: true,
        mode: 'demo',
        mustChangePassword: false,
        message: 'Demo password updated (connect Supabase to persist password changes).'
      });
      res.cookies.set(TRUSTEE_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: false,
        path: '/',
        maxAge: 60 * 60 * 24 * 7
      });
      return res;
    }

    const authUser = await verifyAndResolveTrusteeUser(sb, trustee.email, currentPassword);
    if (!authUser) {
      return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 401 });
    }

    const { error: updateErr } = await sb.auth.admin.updateUserById(authUser.id, {
      password: newPassword,
      app_metadata: {
        ...(authUser.app_metadata || {}),
        must_change_password: false,
        password_changed: true,
        password_changed_at: new Date().toISOString()
      }
    });

    if (updateErr) {
      return NextResponse.json(
        { error: `Could not update password: ${updateErr.message}` },
        { status: 500 }
      );
    }

    const freshToken = signSessionToken(trustee.email, false);
    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'CHANGE_PASSWORD',
      entityType: 'trustee_session',
      entityId: authUser.id,
      summary: `Trustee ${trustee.email} set a personal password`
    });

    const res = NextResponse.json({ ok: true, mustChangePassword: false });
    res.cookies.set(TRUSTEE_COOKIE_NAME, freshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 7
    });
    return res;
  } catch {
    return NextResponse.json({ error: 'Failed to update password.' }, { status: 500 });
  }
}
