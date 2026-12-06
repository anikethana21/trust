import type { SupabaseClient, User } from '@supabase/supabase-js';
import crypto from 'crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createSupabaseAuthClient, getSupabaseAdmin } from './supabase';

export const TRUSTEE_COOKIE_NAME = 'panchajanya_trustee_session';

// Random ephemeral fallback ensures dev sessions work per-process without a predictable hardcoded string.
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSecret(): string {
  const configured = process.env.TRUSTEE_SESSION_SECRET;
  if (configured && configured.length >= 32) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('TRUSTEE_SESSION_SECRET (32+ characters) must be configured in production.');
  }
  return configured || EPHEMERAL_FALLBACK_SECRET;
}

export function normalizePhoneIdentifier(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('@')) return null;
  const cleaned = trimmed.replace(/[\s\-().]/g, '');
  if (!/^\+?\d+$/.test(cleaned)) return null;

  const digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
  // Standardize 10-digit Indian numbers (or 0-prefixed 11-digit) to +91
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`;
  if (digits.length >= 11 && digits.length <= 15) return `+${digits}`;
  return null;
}

export function normalizeTrusteeIdentifier(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.includes('@')) return trimmed.toLowerCase();
  return normalizePhoneIdentifier(trimmed) || trimmed.toLowerCase();
}

export function getAllowedTrusteeEmails(): string[] {
  const explicitEmails = (process.env.TRUSTEE_EMAILS || '').trim();
  const explicitPhones = (process.env.TRUSTEE_PHONES || '').trim();
  const raw =
    explicitEmails ||
    (explicitPhones
      ? ''
      : 'trustee1@panchajanya.org.in,trustee2@panchajanya.org.in,trustee3@panchajanya.org.in,trustee4@panchajanya.org.in,trustee5@panchajanya.org.in');
  return raw
    .split(',')
    .map((e) => normalizeTrusteeIdentifier(e))
    .filter(Boolean)
    .slice(0, 5);
}

export function getAllowedTrusteePhones(): string[] {
  const raw = (process.env.TRUSTEE_PHONES || '').trim();
  if (!raw) return [];
  const parts = raw.includes(',') ? raw.split(',') : raw.split(/[\s,;]+/);
  return parts
    .map((p) => normalizePhoneIdentifier(p))
    .filter((p): p is string => Boolean(p))
    .slice(0, 5);
}

export function getAllowedTrusteeIdentifiers(): string[] {
  return Array.from(new Set([...getAllowedTrusteeEmails(), ...getAllowedTrusteePhones()]));
}

export function isAllowedTrusteeEmail(identifier: string): boolean {
  const normalized = normalizeTrusteeIdentifier(identifier);
  return Boolean(normalized) && getAllowedTrusteeIdentifiers().includes(normalized);
}

export function isAllowedTrusteeIdentifier(identifier: string): boolean {
  return isAllowedTrusteeEmail(identifier);
}

export function signSessionToken(email: string, mustChangePassword = false): string {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7; // 7 days
  const payload = Buffer.from(
    JSON.stringify({ email: email.toLowerCase(), exp, mcp: Boolean(mustChangePassword) })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined
): { email: string; mustChangePassword: boolean } | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  try {
    const expected = crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed?.email || !parsed?.exp || Date.now() > parsed.exp) return null;
    if (!isAllowedTrusteeEmail(parsed.email)) return null;
    return { email: parsed.email, mustChangePassword: Boolean(parsed.mcp) };
  } catch {
    return null;
  }
}

export async function getAuthenticatedTrustee(): Promise<{ email: string; mustChangePassword: boolean } | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(TRUSTEE_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function requireActiveTrustee(): Promise<
  | { trustee: { email: string; mustChangePassword: boolean }; errorResponse: null }
  | { trustee: null; errorResponse: NextResponse }
> {
  const trustee = await getAuthenticatedTrustee();
  if (!trustee) {
    return {
      trustee: null,
      errorResponse: NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    };
  }
  if (trustee.mustChangePassword) {
    return {
      trustee: null,
      errorResponse: NextResponse.json(
        {
          error: 'Please change the shared primary password to your personal password before making changes.',
          code: 'PASSWORD_CHANGE_REQUIRED'
        },
        { status: 403 }
      )
    };
  }
  return { trustee, errorResponse: null };
}

export function shouldRequirePasswordChange(user: User | null | undefined, passwordUsed: string): boolean {
  if (!user) return false;
  if (user.app_metadata?.must_change_password === true) return true;
  const initialPw = process.env.TRUSTEE_INITIAL_PASSWORD;
  if (initialPw && passwordUsed === initialPw) return true;
  // Require a one-time personal password update on first login when created with the shared primary password
  return user.app_metadata?.password_changed !== true;
}

export async function verifyAndResolveTrusteeUser(
  sb: SupabaseClient,
  normalizedId: string,
  password: string
): Promise<User | null> {
  // Always sign in using a throwaway auth client so `adminClient` never adopts the user's `authenticated` JWT.
  const authClient = createSupabaseAuthClient() || sb;

  if (normalizedId.includes('@')) {
    const { data, error } = await authClient.auth.signInWithPassword({ email: normalizedId, password });
    return !error && data?.user ? data.user : null;
  }

  // 1. Try native Supabase Phone Auth sign-in
  const phoneRes = await authClient.auth.signInWithPassword({ phone: normalizedId, password });
  if (!phoneRes.error && phoneRes.data?.user) {
    return phoneRes.data.user;
  }

  // 2. Fallback: map allowlisted phone to Supabase Auth user phone/metadata, allowed_trustees, or internal phone alias
  let mappedEmail: string | null = null;
  const { data: userPage } = await sb.auth.admin.listUsers({ page: 1, perPage: 100 });
  const matchedUser = userPage?.users?.find((u) => {
    const p1 = u.phone ? normalizePhoneIdentifier(u.phone) : null;
    const metaPhone =
      typeof u.user_metadata?.phone === 'string' ? normalizePhoneIdentifier(u.user_metadata.phone) : null;
    return p1 === normalizedId || metaPhone === normalizedId;
  });

  if (matchedUser?.email) {
    mappedEmail = matchedUser.email;
  } else {
    const { data: trusteeRow } = await sb
      .from('allowed_trustees')
      .select('email')
      .eq('phone', normalizedId)
      .maybeSingle();
    mappedEmail = trusteeRow?.email || `${normalizedId.replace(/\D/g, '')}@phone.trustee.local`;
  }

  if (!mappedEmail) return null;
  const emailRes = await authClient.auth.signInWithPassword({ email: mappedEmail, password });
  return !emailRes.error && emailRes.data?.user ? emailRes.data.user : null;
}

export async function recordAuditLog(params: {
  actorEmail: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  beforeData?: unknown;
  afterData?: unknown;
}) {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  await sb.from('audit_logs').insert({
    actor_email: params.actorEmail,
    action: params.action,
    entity_type: params.entityType,
    entity_id: params.entityId || null,
    summary: params.summary,
    before_data: params.beforeData ?? null,
    after_data: params.afterData ?? null
  });
}
