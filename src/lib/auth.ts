import crypto from 'crypto';
import { cookies } from 'next/headers';
import { getSupabaseAdmin } from './supabase';

export const TRUSTEE_COOKIE_NAME = 'panchajanya_trustee_session';

function getSecret(): string {
  return process.env.TRUSTEE_SESSION_SECRET || 'dev-only-change-me-in-production-32chars';
}

export function getAllowedTrusteeEmails(): string[] {
  const raw = process.env.TRUSTEE_EMAILS ||
    'trustee1@panchajanya.org.in,trustee2@panchajanya.org.in,trustee3@panchajanya.org.in,trustee4@panchajanya.org.in,trustee5@panchajanya.org.in';
  return raw.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean).slice(0, 5);
}

export function isAllowedTrusteeEmail(email: string): boolean {
  return getAllowedTrusteeEmails().includes(email.trim().toLowerCase());
}

export function signSessionToken(email: string): string {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7; // 7 days
  const payload = Buffer.from(JSON.stringify({ email: email.toLowerCase(), exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): { email: string } | null {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed?.email || !parsed?.exp || Date.now() > parsed.exp) return null;
    if (!isAllowedTrusteeEmail(parsed.email)) return null;
    return { email: parsed.email };
  } catch {
    return null;
  }
}

export async function getAuthenticatedTrustee(): Promise<{ email: string } | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(TRUSTEE_COOKIE_NAME)?.value;
  return verifySessionToken(token);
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
