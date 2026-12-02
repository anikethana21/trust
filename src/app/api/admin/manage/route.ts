import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedTrustee, recordAuditLog } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase';

export async function GET() {
  const trustee = await getAuthenticatedTrustee();
  if (!trustee) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const sb = getSupabaseAdmin();
  if (!sb) {
    return NextResponse.json({ auditLogs: [], donations: [] });
  }

  const [logsRes, donationsRes] = await Promise.all([
    sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(50),
    sb.from('donations').select('*').order('created_at', { ascending: false }).limit(50)
  ]);

  return NextResponse.json({
    auditLogs: logsRes.data || [],
    donations: donationsRes.data || []
  });
}

export async function POST(req: NextRequest) {
  const trustee = await getAuthenticatedTrustee();
  if (!trustee) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const sb = getSupabaseAdmin();
  if (!sb) {
    return NextResponse.json({ ok: true, mode: 'demo' });
  }

  const body = await req.json();

  if (body.action === 'replace_stat') {
    const { data: before } = await sb.from('impact_stats').select('*').eq('id', body.id).single();
    const { data: after } = await sb
      .from('impact_stats')
      .update({
        value_text: body.value_text,
        label_kn: body.label_kn,
        label_en: body.label_en,
        is_placeholder: false,
        updated_at: new Date().toISOString()
      })
      .eq('id', body.id)
      .select()
      .single();

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'REPLACE_PLACEHOLDER',
      entityType: 'impact_stats',
      entityId: body.id,
      summary: `Replaced stat "${after?.label_en}" -> ${after?.value_text}`,
      beforeData: before,
      afterData: after
    });
    return NextResponse.json({ ok: true, data: after });
  }

  if (body.action === 'reorder_category') {
    const { data: cats } = await sb.from('categories').select('*').order('sort_order', { ascending: true });
    if (!cats) return NextResponse.json({ ok: false });
    const idx = cats.findIndex((c) => c.id === body.id);
    const swapIdx = body.direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= cats.length) return NextResponse.json({ ok: true });

    const a = cats[idx];
    const b = cats[swapIdx];
    await Promise.all([
      sb.from('categories').update({ sort_order: b.sort_order }).eq('id', a.id),
      sb.from('categories').update({ sort_order: a.sort_order }).eq('id', b.id)
    ]);

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'REORDER_CATEGORY',
      entityType: 'categories',
      entityId: a.id,
      summary: `Moved category "${a.name_en}" ${body.direction}`
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'verify_donation') {
    const receiptNo = `SPCT-80G-${Date.now().toString().slice(-6)}`;
    const { data: after } = await sb
      .from('donations')
      .update({
        status: 'verified',
        verified_by: trustee.email,
        receipt_no: receiptNo
      })
      .eq('id', body.id)
      .select()
      .single();

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'VERIFY_DONATION',
      entityType: 'donations',
      entityId: body.id,
      summary: `Verified donation Rs.${after?.amount_inr} from ${after?.donor_name} (${receiptNo})`,
      afterData: after
    });
    return NextResponse.json({ ok: true, data: after });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
