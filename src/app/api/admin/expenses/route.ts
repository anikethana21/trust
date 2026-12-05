import { NextRequest, NextResponse } from 'next/server';
import { recordAuditLog, requireActiveTrustee } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase';

export async function GET() {
  const { trustee, errorResponse } = await requireActiveTrustee();
  if (errorResponse) return errorResponse;

  const sb = getSupabaseAdmin();
  if (!sb) {
    return NextResponse.json({ mode: 'demo', expenses: [] });
  }

  const { data, error } = await sb
    .from('activity_expenses')
    .select('*')
    .order('activity_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ mode: 'supabase', expenses: data || [] });
}

export async function POST(req: NextRequest) {
  const { trustee, errorResponse } = await requireActiveTrustee();
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const sb = getSupabaseAdmin();
  if (!sb) {
    return NextResponse.json({ ok: true, mode: 'demo' });
  }

  if (body.action === 'upsert') {
    const row = body.row || {};
    const amount = Number(row.amount_spent_inr ?? 0);
    const payload = {
      activity_date: row.activity_date || new Date().toISOString().slice(0, 10),
      category_id: row.category_id || null,
      category_name: String(row.category_name || 'General'),
      activity_title: String(row.activity_title || 'Untitled Activity'),
      vendor_or_payee: String(row.vendor_or_payee || ''),
      amount_spent_inr: Number.isFinite(amount) ? amount : 0,
      payment_mode: String(row.payment_mode || 'UPI'),
      notes: String(row.notes || ''),
      recorded_by: trustee.email,
      updated_at: new Date().toISOString()
    };

    const isExistingUuid = typeof row.id === 'string' && !row.id.startsWith('exp-');
    if (isExistingUuid) {
      const { data: after, error } = await sb
        .from('activity_expenses')
        .update(payload)
        .eq('id', row.id)
        .select()
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await recordAuditLog({
        actorEmail: trustee.email,
        action: 'UPDATE_EXPENSE',
        entityType: 'activity_expenses',
        entityId: after.id,
        summary: `Updated confidential expense "${after.activity_title}" (Rs.${after.amount_spent_inr})`
      });
      return NextResponse.json({ ok: true, data: after });
    }

    const { data: created, error } = await sb
      .from('activity_expenses')
      .insert(payload)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'CREATE_EXPENSE',
      entityType: 'activity_expenses',
      entityId: created.id,
      summary: `Recorded confidential expense "${created.activity_title}" (Rs.${created.amount_spent_inr})`
    });
    return NextResponse.json({ ok: true, data: created });
  }

  if (body.action === 'delete') {
    const { data: before } = await sb
      .from('activity_expenses')
      .select('*')
      .eq('id', body.id)
      .maybeSingle();
    const { error } = await sb.from('activity_expenses').delete().eq('id', body.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'DELETE_EXPENSE',
      entityType: 'activity_expenses',
      entityId: body.id,
      summary: `Deleted confidential expense "${before?.activity_title || body.id}"`
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
