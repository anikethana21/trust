import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

function normalizePhone(raw) {
  const cleaned = String(raw || '').trim().replace(/[\s\-().]/g, '');
  if (!/^\+?\d+$/.test(cleaned)) return null;
  const digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`;
  if (digits.length >= 11 && digits.length <= 15) return `+${digits}`;
  return null;
}

loadEnvLocal();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const initialPassword = process.env.TRUSTEE_INITIAL_PASSWORD;
const rawPhones = (process.env.TRUSTEE_PHONES || '').trim();
const phones = (rawPhones.includes(',') ? rawPhones.split(',') : rawPhones.split(/[\s,;]+/))
  .map(normalizePhone)
  .filter(Boolean)
  .slice(0, 5);

if (!supabaseUrl || !serviceKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}
if (!phones.length) {
  console.error('Set TRUSTEE_PHONES in .env.local (e.g. +919876543210,+919876543211)');
  process.exit(1);
}
if (!initialPassword || initialPassword.length < 6) {
  console.error('Set TRUSTEE_INITIAL_PASSWORD (6+ chars) in .env.local first');
  process.exit(1);
}

const sb = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const { data: listData, error: listErr } = await sb.auth.admin.listUsers({ page: 1, perPage: 100 });
if (listErr) {
  console.error('Failed to list Supabase Auth users:', listErr.message);
  process.exit(1);
}

const existingUsers = listData?.users || [];

for (let i = 0; i < phones.length; i++) {
  const phone = phones[i];
  const aliasEmail = `${phone.replace(/\D/g, '')}@phone.trustee.local`;

  const match = existingUsers.find(
    (u) => normalizePhone(u.phone) === phone || u.email === aliasEmail
  );

  if (!match) {
    const { data: created, error: createErr } = await sb.auth.admin.createUser({
      email: aliasEmail,
      phone,
      password: initialPassword,
      email_confirm: true,
      phone_confirm: true,
      user_metadata: { phone, full_name: `Trustee ${i + 1}` },
      app_metadata: { must_change_password: true, password_changed: false }
    });
    if (createErr) {
      console.error(`Failed creating ${phone}:`, createErr.message);
      continue;
    }
    console.log(`Created trustee login for ${phone} (id: ${created.user?.id})`);
  } else if (match.app_metadata?.password_changed === true) {
    console.log(`Skipped ${phone}: personal password already set by trustee.`);
  } else {
    const { error: updErr } = await sb.auth.admin.updateUserById(match.id, {
      phone,
      email_confirm: true,
      phone_confirm: true,
      password: initialPassword,
      user_metadata: { ...(match.user_metadata || {}), phone },
      app_metadata: { ...(match.app_metadata || {}), must_change_password: true, password_changed: false }
    });
    if (updErr) {
      console.error(`Failed updating ${phone}:`, updErr.message);
      continue;
    }
    console.log(`Updated initial password for ${phone}`);
  }

  await sb.from('allowed_trustees').upsert(
    {
      email: match?.email || aliasEmail,
      phone,
      full_name: `Trustee ${i + 1}`,
      role: 'trustee'
    },
    { onConflict: 'email' }
  );
}

console.log('Trustee provisioning complete.');
